import {
  Prisma,
  type EstadoActividad,
  type EstadoMembresia,
  type RolMembresia,
} from '@prisma/client'
import {
  CONFIGURACION_POR_DEFECTO,
  EQUIPOS_ESPERADOS_POR_DEFECTO,
  PERMISOS_COORGANIZADOR_POR_DEFECTO,
  diaEnCDMX,
  fechasPorDefecto,
  validarCambioDeFechas,
  type FechasActividad,
  esEstadoFormacionEquipos,
  parsearEstadoEspacioEquipo,
  type AccionActividad,
  type EstadoEspacioEquipo,
  type EstadoFormacionEquipos,
  type FuncionSeguimiento,
  type PermisoCoorganizador,
} from '@plataforma/shared'
import { prisma } from '../../data/prisma.js'
import {
  ErrorAccionNoPermitida,
  ErrorActividadNoEncontrada,
  ErrorClaveInvalida,
  ErrorFaseNoPermiteAccion,
  ErrorFuncionConDatos,
  ErrorInscripcionCerrada,
  ErrorOrganizadorUnico,
  ErrorSinParticipantes,
  ErrorValidacion,
  ErrorUsuarioNoEncontrado,
  ErrorYaEsMiembro,
} from '../../errores.js'
import { registrarEvento } from '../historial/historial.service.js'
import {
  autorizar,
  capacidadesDe,
  type ContextoActorActividad,
  type MotivoRechazo,
  type ResultadoAutorizacion,
} from './capacidades.js'
import {
  COMPROBADORES_DE_DATOS,
  elementosEspacioConDatos,
  evaluarCambioEnCurso,
} from './cambiosDeFuncion.js'
import { generarClaveIngreso } from './claveIngreso.js'
import type {
  CambiosActividad,
  CambiosLimitesEquipo,
  DatosCrearActividadValidados,
} from './validacion.js'
import { recalcularCalendariosDeActividad } from './recalculoCalendarios.js'
import {
  aFechaCalendario,
  finDeDiaEnCDMX,
  parsearFechaCalendario,
} from '../../utilidades/fechas.js'

// Fase que expone la API, calcada de
// apps/web/src/features/actividades/tipos.ts (FaseActividad): las seis fases
// del ciclo de vida (docs/diseno-desarrollo-general.md §6.1). Formación de
// equipos ya no se pliega en inscripción: con Equipos deja de ser transicional
// y las pantallas necesitan distinguirla.
export type FaseActividad =
  'configuracion' | 'inscripcion' | 'formacion_equipos' | 'desarrollo' | 'cierre' | 'archivada'

export type RolActividad = 'organizador' | 'co-organizador' | 'participante'

export interface ActividadRespuesta {
  id: string
  nombre: string
  objetivo: string
  fase: FaseActividad
  rol: RolActividad
  numParticipantes: number
  fechaClave: string
  claveIngreso?: string
  // Nombre completo de quien organiza (docs/diseno-desarrollo-general.md §4.6:
  // toda actividad tiene exactamente una membresía de organizador). El
  // buscador de "Organizo"/"Participo" lo usa junto con nombre y clave.
  nombreOrganizador: string
  informacionGeneral: string
  fechaInicio: string
  fechaTermino: string
  fechaLimiteInscripcion: string
  plazoCierreDias: number
  numeroEquiposEsperado: number
  // Ajuste de la formación de equipos (P-27); nulo = sin límite.
  tamanoMinimoEquipo: number | null
  tamanoMaximoEquipo: number | null
}

// GET /api/actividades/{id} agrega el conjunto de capacidades del actor y la
// configuración de las funciones a la forma básica de
// ActividadRespuesta (docs/diseno-desarrollo-nucleo.md §4.3 y §7.7). El
// listado (GET /api/actividades) no los incluye: ninguna pantalla que lo
// consume decide acciones por elemento (§4.2, clave de query por id).
export interface OpcionesBloqueadas {
  /** Las opciones que ya no se pueden elegir, o todas salvo la actual. */
  opciones: string[] | 'todas'
  motivo: string
}

export interface ActividadConCapacidades extends ActividadRespuesta {
  /** Solo con ajustar_funciones (desarrollo y cierre): ver
   * opcionesBloqueadasEnCurso. */
  opcionesBloqueadas?: Record<string, OpcionesBloqueadas>
  capacidades: AccionActividad[]
  configuracion: Record<FuncionSeguimiento, string>
  // La propia membresía del actor en esta actividad (nucleo §9.3, §10.4):
  // lo que necesita el cliente para saber si una fila con autoría (una
  // entrada de bitácora, un comentario) es suya, sin tener que preguntarle
  // al servidor otra vez. No es nueva autorización: el servidor ya la
  // comprueba en cada escritura; esto solo evita una comparación redundante
  // de "¿este autor soy yo?" fuera de las pantallas con equipo, donde
  // equipo.idMiMembresia ya cumple el mismo papel.
  idMiMembresia: string
}

// Forma mínima de membresía que necesita la función de autorización: la que
// deja lista middleware/contextoActividad.ts. No importamos el tipo desde
// ahí para no crear una dependencia servicio → middleware; ambos apuntan a
// la misma forma por coincidencia de contrato, no por herencia de tipo.
export interface MembresiaConPermisos {
  rol: RolMembresia
  estado: EstadoMembresia
  permisos: { permiso: PermisoCoorganizador }[]
}

function contextoDe(membresia: MembresiaConPermisos): ContextoActorActividad {
  return {
    rol: membresia.rol,
    estadoMembresia: membresia.estado,
    permisos: new Set(membresia.permisos.map((p) => p.permiso)),
  }
}

// Traduce el resultado de autorizar() a la respuesta de la API
// (docs/diseno-desarrollo-nucleo.md §3.3): 409 si es la fase la que impide
// la acción, 403 si es el rol.
function lanzarErrorDeAutorizacion(motivo: MotivoRechazo, mensajeFase: string): never {
  if (motivo === 'fase') throw new ErrorFaseNoPermiteAccion(mensajeFase)
  if (motivo === 'funcion') {
    throw new ErrorFaseNoPermiteAccion(
      'La configuración actual de la formación de equipos no permite esta acción.',
    )
  }
  throw new ErrorAccionNoPermitida()
}

// Lo que otros módulos siembran al crearse una actividad, dentro de la misma
// transacción: hoy, la estructura de la calificación por defecto (Evaluación,
// general §4.2). El módulo dueño se registra al cargarse, como los
// comprobadores de cambiosDeFuncion.ts, porque importarlo aquí crearía un
// ciclo (Actividades → Evaluación → Actividades).
type AlCrearActividad = (tx: Prisma.TransactionClient, idActividad: string) => Promise<void>
const AL_CREAR_ACTIVIDAD: AlCrearActividad[] = []

export function registrarAlCrearActividad(alCrear: AlCrearActividad): void {
  AL_CREAR_ACTIVIDAD.push(alCrear)
}

// Punto de entrada de autorización para otros módulos (Seguimiento
// decide sobre sus propios datos, pero la matriz de permisos de la actividad
// es de este módulo: nucleo §2.2, "una sola función"). Lanza el error de
// dominio que corresponde; si no lanza, la acción está concedida.
export function exigirAccion(
  membresia: MembresiaConPermisos,
  accion: AccionActividad,
  estado: EstadoActividad,
  mensajeFase: string,
  formacionEquipos?: EstadoFormacionEquipos,
): void {
  const resultado = autorizar(contextoDe(membresia), accion, { estado, formacionEquipos })
  if (!resultado.concedido) lanzarErrorDeAutorizacion(resultado.motivo, mensajeFase)
}

// Variante de exigirAccion que no lanza: para quien decide entre dos caminos
// según lo que el actor pueda hacer (por ejemplo, un participante que crea un
// equipo por elegir_equipo y quien organiza por formar_equipos). La decisión
// sigue siendo de autorizar(): esto solo la expone.
export function autorizarAccion(
  membresia: MembresiaConPermisos,
  accion: AccionActividad,
  estado: EstadoActividad,
  formacionEquipos?: EstadoFormacionEquipos,
): ResultadoAutorizacion {
  return autorizar(contextoDe(membresia), accion, { estado, formacionEquipos })
}

// Lanza el error de dominio que corresponde a un rechazo ya calculado.
export function lanzarSiRechazada(resultado: ResultadoAutorizacion, mensajeFase: string): void {
  if (!resultado.concedido) lanzarErrorDeAutorizacion(resultado.motivo, mensajeFase)
}

const FASE_POR_ESTADO: Record<EstadoActividad, FaseActividad> = {
  configuracion: 'configuracion',
  inscripcion: 'inscripcion',
  formacion_equipos: 'formacion_equipos',
  desarrollo: 'desarrollo',
  cierre: 'cierre',
  archivada: 'archivada',
}

const ROL_POR_ROL_MEMBRESIA: Record<RolMembresia, RolActividad> = {
  organizador: 'organizador',
  co_organizador: 'co-organizador',
  participante: 'participante',
}

interface ActividadConMembresiasYConteo {
  idActividad: string
  nombre: string
  objetivo: string
  informacionGeneral: string
  fechaInicio: Date
  fechaTermino: Date
  fechaLimiteInscripcion: Date
  plazoCierreDias: number
  numeroEquiposEsperado: number
  tamanoMinimoEquipo: number | null
  tamanoMaximoEquipo: number | null
  estado: EstadoActividad
  claveIngreso: string | null
  membresias: { rol: RolMembresia }[]
}

interface ActividadConMembresiasYConfiguracion extends ActividadConMembresiasYConteo {
  configuracion: { funcion: FuncionSeguimiento; estado: string }[]
}

const INCLUIR_MEMBRESIAS_Y_CONFIGURACION = {
  membresias: { select: { rol: true as const } },
  configuracion: true as const,
}

// numParticipantes cuenta solo membresías con rol=participante, no toda
// membresía activa: co-organizadores no son "participantes" del trabajo en
// equipo (docs/diseno-desarrollo-nucleo.md §7.7 no lo distingue; al nacer la
// actividad solo existe el organizador, así que ambas lecturas dan 0 aquí).
function aRespuesta(
  actividad: ActividadConMembresiasYConteo,
  rolDelActor: RolMembresia,
  nombreOrganizador: string,
): ActividadRespuesta {
  const numParticipantes = actividad.membresias.filter((m) => m.rol === 'participante').length

  return {
    id: actividad.idActividad,
    nombre: actividad.nombre,
    objetivo: actividad.objetivo,
    fase: FASE_POR_ESTADO[actividad.estado],
    rol: ROL_POR_ROL_MEMBRESIA[rolDelActor],
    numParticipantes,
    // Texto derivado, no una columna (docs/diseno-desarrollo-nucleo.md §7.2):
    // igual que apps/web/.../actividades.api.ts construye su mock.
    fechaClave: `Clave: ${actividad.claveIngreso}`,
    claveIngreso: actividad.claveIngreso ?? undefined,
    nombreOrganizador,
    informacionGeneral: actividad.informacionGeneral,
    fechaInicio: aFechaCalendario(actividad.fechaInicio),
    fechaTermino: aFechaCalendario(actividad.fechaTermino),
    fechaLimiteInscripcion: aFechaCalendario(actividad.fechaLimiteInscripcion),
    plazoCierreDias: actividad.plazoCierreDias,
    numeroEquiposEsperado: actividad.numeroEquiposEsperado,
    tamanoMinimoEquipo: actividad.tamanoMinimoEquipo,
    tamanoMaximoEquipo: actividad.tamanoMaximoEquipo,
  }
}

function aMapaConfiguracion(
  filas: { funcion: FuncionSeguimiento; estado: string }[],
): Record<FuncionSeguimiento, string> {
  const mapa = {} as Record<FuncionSeguimiento, string>
  for (const fila of filas) mapa[fila.funcion] = fila.estado
  return mapa
}

// Estado de la función `formacion_equipos` a partir de las filas de
// configuración de la actividad. Un valor que no esté en el catálogo (dato
// corrupto) se trata como ausente: las acciones que dependen de él se cierran.
export function estadoFormacionEquipos(
  filas: { funcion: FuncionSeguimiento; estado: string }[],
): EstadoFormacionEquipos | undefined {
  const estado = filas.find((fila) => fila.funcion === 'formacion_equipos')?.estado
  return esEstadoFormacionEquipos(estado) ? estado : undefined
}

function aRespuestaConCapacidades(
  actividad: ActividadConMembresiasYConfiguracion,
  membresiaActor: MembresiaActor,
  nombreOrganizador: string,
): ActividadConCapacidades {
  return {
    ...aRespuesta(actividad, membresiaActor.rol, nombreOrganizador),
    capacidades: capacidadesDe(contextoDe(membresiaActor), {
      estado: actividad.estado,
      formacionEquipos: estadoFormacionEquipos(actividad.configuracion),
    }),
    configuracion: aMapaConfiguracion(actividad.configuracion),
    idMiMembresia: membresiaActor.idMembresia,
  }
}

async function cargarActividadConMembresiasYConfiguracion(
  idActividad: string,
): Promise<ActividadConMembresiasYConfiguracion> {
  return prisma.actividad.findUniqueOrThrow({
    where: { idActividad },
    include: INCLUIR_MEMBRESIAS_Y_CONFIGURACION,
  })
}

/** Toma la fila de la actividad con FOR UPDATE y la relee: autorizar contra
 * una fase leída antes del candado puede eludir una transición que otra
 * petición confirma mientras esta espera. Toda escritura de Configuración
 * (configurarFuncion, fijarLimitesEquipo) autoriza y escribe sobre este
 * mismo estado, dentro de la transacción que lo bloqueó. */
async function bloquearActividadParaConfiguracion(
  tx: Prisma.TransactionClient,
  idActividad: string,
) {
  await tx.$queryRaw`SELECT 1 FROM actividades WHERE id_actividad = ${idActividad} FOR UPDATE`
  return tx.actividad.findUniqueOrThrow({ where: { idActividad } })
}

const INTENTOS_MAXIMOS_CLAVE_INGRESO = 5

function esColisionClaveIngreso(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    (error.meta?.target as string[] | undefined)?.includes('clave_ingreso') === true
  )
}

// Crea la actividad y, en la misma transacción, la membresía de organizador
// para quien la crea (docs/diseno-desarrollo-nucleo.md §7.7). La clave de
// ingreso se genera aquí y no al abrir la inscripción por separado: decisión
// de producto documentada en docs/diseno-desarrollo-general.md §5.1. Se
// reintenta en colisión de unicidad de la clave (§7.2).
export async function crearActividad(
  idUsuarioOrganizador: string,
  // Nombre de quien organiza, resuelto por quien llama (la ruta ya tiene al
  // actor completo en sesión): quien crea la actividad es su organizador, así
  // que no hace falta una consulta aparte para saber quién es.
  nombreOrganizador: string,
  datos: DatosCrearActividadValidados,
  ahora: Date = new Date(),
): Promise<ActividadRespuesta> {
  // Lo que no llega nace con valores por defecto (propuesta del 21 nov: las
  // fechas se ajustan en Planeación, no al crear).
  const porDefecto = fechasPorDefecto(diaEnCDMX(ahora))
  const fechaPorDefecto = (campo: 'fechaInicio' | 'fechaTermino' | 'fechaLimiteInscripcion') =>
    datos[campo] ?? (parsearFechaCalendario(porDefecto[campo]) as Date)

  for (let intento = 1; intento <= INTENTOS_MAXIMOS_CLAVE_INGRESO; intento += 1) {
    const claveIngreso = generarClaveIngreso()

    try {
      const actividad = await prisma.$transaction(async (tx) => {
        const creada = await tx.actividad.create({
          data: {
            nombre: datos.nombre,
            objetivo: datos.objetivo,
            informacionGeneral: datos.informacionGeneral,
            fechaInicio: fechaPorDefecto('fechaInicio'),
            fechaTermino: fechaPorDefecto('fechaTermino'),
            fechaLimiteInscripcion: fechaPorDefecto('fechaLimiteInscripcion'),
            plazoCierreDias: datos.plazoCierreDias ?? porDefecto.plazoCierreDias,
            numeroEquiposEsperado: datos.numeroEquiposEsperado ?? EQUIPOS_ESPERADOS_POR_DEFECTO,
            estado: 'inscripcion',
            claveIngreso,
          },
        })

        await tx.membresia.create({
          data: {
            idActividad: creada.idActividad,
            idUsuario: idUsuarioOrganizador,
            rol: 'organizador',
            estado: 'activa',
          },
        })

        // Configuración por defecto de cada función (P-25, nucleo
        // §7.1 y §7.9): se insertan aquí y no se dejan implícitas, porque
        // una función sin fila no tiene un estado que autorizar() ni el
        // cliente puedan leer.
        await tx.configuracionFuncion.createMany({
          data: Object.entries(CONFIGURACION_POR_DEFECTO).map(([funcion, estado]) => ({
            idActividad: creada.idActividad,
            funcion: funcion as FuncionSeguimiento,
            estado,
          })),
        })

        for (const alCrear of AL_CREAR_ACTIVIDAD) await alCrear(tx, creada.idActividad)

        await registrarEvento(tx, {
          idActividad: creada.idActividad,
          tipoActor: 'usuario',
          idUsuarioActor: idUsuarioOrganizador,
          tipoEvento: 'actividad_creada',
          tipoEntidad: 'actividad',
          idEntidad: creada.idActividad,
          datos: { nombre: creada.nombre },
          categoria: 'estructura',
        })

        return creada
      })

      return aRespuesta({ ...actividad, membresias: [] }, 'organizador', nombreOrganizador)
    } catch (error) {
      if (esColisionClaveIngreso(error) && intento < INTENTOS_MAXIMOS_CLAVE_INGRESO) continue
      throw error
    }
  }

  // Inalcanzable: el bucle anterior siempre retorna o lanza.
  throw new Error('No fue posible generar una clave de ingreso única.')
}

// Actividades donde el actor tiene membresía activa, con su rol en cada una
// (docs/diseno-desarrollo-nucleo.md §7.7, clave de query ['actividades'] de
// §4.2).
export async function listarActividadesDeUsuario(idUsuario: string): Promise<ActividadRespuesta[]> {
  const membresias = await prisma.membresia.findMany({
    where: { idUsuario, estado: 'activa' },
    include: { actividad: { include: { membresias: { select: { rol: true } } } } },
    orderBy: { fechaUnion: 'desc' },
  })

  // Una sola consulta para todas las actividades del listado en vez de una
  // por fila (N+1): ver nombresDeOrganizadores.
  const nombres = await nombresDeOrganizadores(membresias.map((m) => m.actividad.idActividad))

  return membresias.map((membresia) =>
    aRespuesta(membresia.actividad, membresia.rol, nombres.get(membresia.actividad.idActividad)!),
  )
}

export interface VistaPreviaActividad {
  nombre: string
  objetivo: string
  nombreOrganizador: string
}

interface UsuarioNombre {
  nombre: string
  apellidoPaterno: string
  apellidoMaterno: string
}

export function nombreCompleto(usuario: UsuarioNombre): string {
  return `${usuario.nombre} ${usuario.apellidoPaterno} ${usuario.apellidoMaterno}`
}

// Nombre completo de quien organiza cada actividad, en una sola consulta en
// vez de una por fila (docs/diseno-desarrollo-general.md §4.6: toda
// actividad tiene exactamente una membresía de organizador). Si a alguna de
// las actividades pedidas le falta, es un dato inconsistente y no un caso
// normal a tolerar en silencio.
async function nombresDeOrganizadores(idsActividades: string[]): Promise<Map<string, string>> {
  if (idsActividades.length === 0) return new Map()

  const organizadores = await prisma.membresia.findMany({
    where: { idActividad: { in: idsActividades }, rol: 'organizador' },
    include: {
      usuario: { select: { nombre: true, apellidoPaterno: true, apellidoMaterno: true } },
    },
  })

  const nombres = new Map(organizadores.map((m) => [m.idActividad, nombreCompleto(m.usuario)]))
  for (const id of idsActividades) {
    if (!nombres.has(id)) throw new Error(`La actividad ${id} no tiene organizador.`)
  }
  return nombres
}

// Variante de una sola actividad, para los caminos que ya resolvieron su id
// (la vista previa por clave, o justo después de unirse).
async function nombreDelOrganizador(idActividad: string): Promise<string> {
  const nombres = await nombresDeOrganizadores([idActividad])
  return nombres.get(idActividad)!
}

function tieneParticipantes(actividad: { membresias: { rol: RolMembresia }[] }): boolean {
  return actividad.membresias.some((m) => m.rol === 'participante')
}

// La fecha límite de inscripción ya pasó (final del día en CDMX, nucleo §3.1).
// Sola no basta para que la inscripción haya cerrado: además hace falta al
// menos un participante (§7.4); ver inscripcionCerradaPorFecha.
function fechaLimiteVencida(actividad: { fechaLimiteInscripcion: Date }, ahora: Date): boolean {
  return finDeDiaEnCDMX(actividad.fechaLimiteInscripcion) <= ahora
}

// Una actividad que cumple las dos condiciones de la transición automática
// Inscripción → Formación (fecha vencida y al menos un participante) ya no
// admite uniones aunque la tarea programada todavía no la haya avanzado.
// Es la salvaguarda de nucleo §7.5 ("la capa de servicios comprueba la fecha
// antes de autorizar, de modo que un retraso de la tarea nunca autorice una
// acción que la fase ya no permite"). Sin participantes la transición no
// ocurre y la actividad sigue en inscripción (§7.4, caso límite), así que ahí
// la clave sigue valiendo.
function inscripcionCerradaPorFecha(
  actividad: { fechaLimiteInscripcion: Date; membresias: { rol: RolMembresia }[] },
  ahora: Date,
): boolean {
  return fechaLimiteVencida(actividad, ahora) && tieneParticipantes(actividad)
}

// GET /api/claves/{clave} (docs/diseno-desarrollo-nucleo.md §7.7 y §3.3): la
// única ruta de la API que no exige membresía, así que devuelve solo lo
// mínimo para decidir si unirse — nombre, objetivo y quién organiza — y nada
// que permita distinguir esta actividad de otra ajena.
// Antes de unirse: por qué no se puede, cuando la clave sí es de una
// actividad. Ya estar en ella (o organizarla) y que la inscripción haya
// cerrado son casos distintos del de una clave que no existe, y quien los
// vive necesita saber cuál es (revisión del 30 nov).
async function exigirClaveParaUnirse(clave: string, idUsuario: string, ahora = new Date()) {
  const actividad = await prisma.actividad.findFirst({
    where: { claveIngreso: clave },
    include: { membresias: { select: { rol: true, idUsuario: true, estado: true } } },
  })
  if (!actividad || actividad.estado === 'archivada') throw new ErrorClaveInvalida()

  const mia = actividad.membresias.find((m) => m.idUsuario === idUsuario && m.estado === 'activa')
  if (mia) {
    throw new ErrorYaEsMiembro({
      organiza: mia.rol !== 'participante',
      idActividad: actividad.idActividad,
    })
  }
  if (actividad.estado !== 'inscripcion' || inscripcionCerradaPorFecha(actividad, ahora)) {
    throw new ErrorInscripcionCerrada()
  }
  return actividad
}

export async function buscarActividadPorClave(
  clave: string,
  idUsuario: string,
): Promise<VistaPreviaActividad> {
  const actividad = await exigirClaveParaUnirse(clave, idUsuario)

  return {
    nombre: actividad.nombre,
    objetivo: actividad.objetivo,
    nombreOrganizador: await nombreDelOrganizador(actividad.idActividad),
  }
}

// POST /api/claves/{clave}/union (docs/diseno-desarrollo-nucleo.md §7.7): se
// une como participante. La colisión de unicidad (idActividad, idUsuario) es
// la fuente de verdad de "ya es miembro" y no una comprobación previa, para
// no dejar una ventana entre leer y escribir.
export async function unirseConClave(
  clave: string,
  idUsuario: string,
): Promise<ActividadRespuesta> {
  const actividad = await exigirClaveParaUnirse(clave, idUsuario)

  try {
    await prisma.$transaction(async (tx) => {
      // La fase se leyó arriba, fuera de esta transacción: un cierre de
      // inscripción que esté ejecutándose ahora mismo aún no es visible y la
      // clave parecería vigente. FOR SHARE bloquea la fila contra ese UPDATE
      // (escribirCierreInscripcion) y, si el cierre ya confirmó, la
      // vuelve a evaluar y no la encuentra: o entra antes del cierre, o se
      // trata como clave inválida, nunca como membresía posterior a él.
      const abierta = await tx.$queryRaw<{ id_actividad: string }[]>`
        SELECT id_actividad FROM actividades
        WHERE id_actividad = ${actividad.idActividad} AND estado = 'inscripcion'
        FOR SHARE`
      if (abierta.length === 0) throw new ErrorClaveInvalida()

      await tx.membresia.create({
        data: {
          idActividad: actividad.idActividad,
          idUsuario,
          rol: 'participante',
          estado: 'activa',
        },
      })
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ErrorYaEsMiembro()
    }
    throw error
  }

  const actividadActualizada = await prisma.actividad.findUniqueOrThrow({
    where: { idActividad: actividad.idActividad },
    include: { membresias: { select: { rol: true } } },
  })

  return aRespuesta(
    actividadActualizada,
    'participante',
    await nombreDelOrganizador(actividad.idActividad),
  )
}

// GET /api/actividades/{id} (docs/diseno-desarrollo-nucleo.md §7.7):
// actividad, configuración y capacidades del actor. middleware/contextoActividad.ts
// ya resolvió que el actor es miembro; aquí solo se construye la respuesta.
export async function obtenerActividadPorId(
  idActividad: string,
  membresiaActor: MembresiaActor,
): Promise<ActividadConCapacidades> {
  const actividad = await cargarActividadConMembresiasYConfiguracion(idActividad)
  const respuesta = aRespuestaConCapacidades(
    actividad,
    membresiaActor,
    await nombreDelOrganizador(idActividad),
  )
  if (!respuesta.capacidades.includes('ajustar_funciones')) return respuesta
  return {
    ...respuesta,
    opcionesBloqueadas: await opcionesBloqueadasEnCurso(idActividad, respuesta.configuracion),
  }
}

// Durante el desarrollo y el cierre, qué opciones de cada función ya no se
// pueden elegir y por qué, para que Planeación las muestre deshabilitadas
// en vez de rechazarlas después de elegirlas (revisión del 30 nov). Misma
// regla que evaluarCambioEnCurso. Clave: la función, o
// "espacio_equipo:<elemento>".
async function opcionesBloqueadasEnCurso(
  idActividad: string,
  configuracion: Record<string, string>,
): Promise<Record<string, OpcionesBloqueadas>> {
  const bloqueadas: Record<string, OpcionesBloqueadas> = {}
  const espacio = parsearEstadoEspacioEquipo(configuracion.espacio_equipo ?? '')
  const conContenido = await elementosEspacioConDatos(prisma, idActividad)
  for (const elemento of conContenido) {
    if (espacio?.[elemento] !== 'deshabilitado') {
      bloqueadas[`espacio_equipo:${elemento}`] = {
        opciones: ['deshabilitado'],
        motivo: 'ya tiene contenido',
      }
    }
  }

  const habilitada = (funcion: FuncionSeguimiento) =>
    !['deshabilitada', 'deshabilitado', undefined].includes(configuracion[funcion])
  const conDatos = async (funcion: FuncionSeguimiento) =>
    habilitada(funcion) ? COMPROBADORES_DE_DATOS[funcion](prisma, idActividad) : null

  // La bitácora y la calificación pueden cambiar de modo, pero no apagarse
  // con datos; los reconocimientos, ni lo uno ni lo otro.
  if (await conDatos('bitacora_individual')) {
    bloqueadas.bitacora_individual = { opciones: ['deshabilitada'], motivo: 'ya tiene entradas' }
  }
  if (await conDatos('calificacion')) {
    bloqueadas.calificacion = { opciones: ['deshabilitada'], motivo: 'ya hay puntajes capturados' }
  }
  const motivoInsignias = await conDatos('insignias')
  if (motivoInsignias) bloqueadas.insignias = { opciones: 'todas', motivo: motivoInsignias }
  return bloqueadas
}

// Lectura mínima para módulos cuyas rutas no cuelgan de /actividades/{id} y
// por tanto no pasan por cargarContextoActividad (p. ej. Seguimiento, en
// /equipos/{id}/elementos): solo la fase, que es lo que exigirAccion
// necesita para usar_espacio_equipo.
export async function obtenerFaseDeActividad(idActividad: string): Promise<EstadoActividad> {
  const actividad = await prisma.actividad.findUniqueOrThrow({
    where: { idActividad },
    select: { estado: true },
  })
  return actividad.estado
}

// Mismo criterio que estadoFormacionEquipos: Seguimiento necesita saber si el
// elemento sobre el que se escribe está deshabilitado (general §3.5, "el
// cliente nunca es la barrera de autorización" — ocultar el formulario no
// basta, el servidor tiene que repetir la comprobación). Un valor ilegible o
// ausente se trata como deshabilitado: lo conservador para una comprobación
// que abre una escritura, al revés que estadoFormacionEquipos.
export async function obtenerEstadoEspacioEquipo(
  idActividad: string,
): Promise<EstadoEspacioEquipo | null> {
  const fila = await prisma.configuracionFuncion.findUnique({
    where: { idActividad_funcion: { idActividad, funcion: 'espacio_equipo' } },
  })
  return fila ? parsearEstadoEspacioEquipo(fila.estado) : null
}

// Mismo criterio que obtenerEstadoEspacioEquipo: Seguimiento necesita saber
// si la función está deshabilitada antes de aceptar una escritura en la
// bitácora (general §6.2), y el cliente oculta el formulario por
// conveniencia pero no es la barrera de autorización (general §3.5). Nulo
// o "deshabilitada" se trata igual por quien llama: ninguno habilita la
// escritura.
export async function obtenerEstadoBitacoraIndividual(idActividad: string): Promise<string | null> {
  const fila = await prisma.configuracionFuncion.findUnique({
    where: { idActividad_funcion: { idActividad, funcion: 'bitacora_individual' } },
  })
  return fila?.estado ?? null
}

// La configuración completa, función por función: Evaluación la necesita
// para saber qué partes de la calificación están apagadas (nucleo §10.3).
export async function obtenerConfiguracionDeActividad(
  idActividad: string,
): Promise<Record<string, string>> {
  const filas = await prisma.configuracionFuncion.findMany({ where: { idActividad } })
  return Object.fromEntries(filas.map((f) => [f.funcion, f.estado]))
}

export type ActorTransicion = { tipo: 'usuario'; idUsuario: string } | { tipo: 'sistema' }

// Escritura y evento de la transición Inscripción → Formación, compartidos
// entre el disparo manual (cerrarInscripcion) y el automático por
// vencimiento de fecha (transicionarActividadesVencidas). Ambos casos
// escriben el mismo cambio; lo único que varía es el actor del evento
// (docs/diseno-desarrollo-general.md §6.1, "las transiciones automáticas
// por fecha son eventos del sistema").
//
// El cambio es condicional a que la actividad siga en inscripción: quien
// llama decidió la transición con una lectura previa, fuera de esta
// transacción, y dos disparos simultáneos (un cierre manual y la tarea, o dos
// cierres) la verían abierta a la vez. El UPDATE condicional serializa a los
// dos sobre la fila; solo el que gana escribe el evento, y devuelve false el
// que llegó tarde para que decida qué responder.
async function escribirCierreInscripcion(
  tx: Prisma.TransactionClient,
  idActividad: string,
  actor: ActorTransicion,
): Promise<boolean> {
  const { count } = await tx.actividad.updateMany({
    where: { idActividad, estado: 'inscripcion' },
    data: { estado: 'formacion_equipos' },
  })
  if (count === 0) return false

  await registrarEvento(tx, {
    idActividad,
    tipoActor: actor.tipo,
    idUsuarioActor: actor.tipo === 'usuario' ? actor.idUsuario : null,
    tipoEvento: 'fase_avanzada',
    tipoEntidad: 'actividad',
    idEntidad: idActividad,
    datos: {
      faseOrigen: 'inscripcion',
      faseDestino: 'formacion_equipos',
      disparadoPor: actor.tipo,
    },
    categoria: 'estructura',
  })
  return true
}

// POST /api/actividades/{id}/inscripcion/cierre (docs/diseno-desarrollo-nucleo.md
// §7.4 y §7.7): cierra la inscripción y pasa a formación de equipos. La
// clave de ingreso deja de admitir uniones como efecto colateral del cambio
// de estado (exigirClaveParaUnirse solo busca en estado 'inscripcion'),
// no por una escritura aparte.
export async function cerrarInscripcion(
  idActividad: string,
  idUsuarioActor: string,
  membresiaActor: MembresiaActor,
): Promise<ActividadConCapacidades> {
  const actividad = await cargarActividadConMembresiasYConfiguracion(idActividad)

  const resultado = autorizar(contextoDe(membresiaActor), 'cerrar_inscripcion', {
    estado: actividad.estado,
  })
  if (!resultado.concedido) {
    lanzarErrorDeAutorizacion(resultado.motivo, 'La inscripción no está abierta en esta actividad.')
  }

  // Precondición de la transición (§7.4): "al menos un participante". Un
  // solo participante sí basta (caso límite de la misma sección).
  const numParticipantes = actividad.membresias.filter((m) => m.rol === 'participante').length
  if (numParticipantes === 0) throw new ErrorSinParticipantes()

  const cerrada = await prisma.$transaction((tx) =>
    escribirCierreInscripcion(tx, idActividad, { tipo: 'usuario', idUsuario: idUsuarioActor }),
  )
  // Otro cierre ganó entre la lectura de arriba y la escritura: para este
  // actor la fase ya no lo permite, igual que si hubiera llegado después.
  if (!cerrada)
    throw new ErrorFaseNoPermiteAccion('La inscripción no está abierta en esta actividad.')

  return obtenerActividadPorId(idActividad, membresiaActor)
}

const DIA_EN_MS = 24 * 60 * 60 * 1000

// Último instante del día de término (CDMX): el trabajo en equipo incluye
// ese día completo, y el cierre empieza al terminar.
function terminoVencido(actividad: { fechaTermino: Date }, ahora: Date): boolean {
  return finDeDiaEnCDMX(actividad.fechaTermino) <= ahora
}

// Último instante del plazo de cierre: fecha de término + plazo_cierre_dias,
// la misma fecha que insignias.service usa para cerrar el ritual.
function plazoDeCierreVencido(
  actividad: { fechaTermino: Date; plazoCierreDias: number },
  ahora: Date,
): boolean {
  const ultimoDia = new Date(
    actividad.fechaTermino.getTime() + actividad.plazoCierreDias * DIA_EN_MS,
  )
  return finDeDiaEnCDMX(ultimoDia) <= ahora
}

// Tarea programada de nucleo §7.5: recorre las actividades con una
// transición por fecha vencida y las hace avanzar, con el sistema como
// actor (tabla de nucleo §7.4):
// - Inscripción → Formación, al vencer la fecha límite de inscripción.
// - Desarrollo → Cierre, al terminar el día de término.
// - Cierre → Archivada, al vencer el plazo de cierre.
// Formación → Desarrollo no tiene fecha: la decide quien organiza al
// confirmar los equipos, o pasa sola en formación autogestionada
// (equipos.service, cerrarSiNadieQuedaSinEquipo).
//
// Un disparo atrasado no deja abierta la inscripción: la búsqueda por clave
// (exigirClaveParaUnirse) aplica la misma condición al leer. Uno
// duplicado no repite ninguna transición: cada UPDATE solo actúa sobre una
// actividad aún en la etapa de origen. Se procesan en orden, así que una
// actividad atrasada varios días (desarrollo con el plazo de cierre ya
// vencido) avanza las dos etapas en la misma corrida.
export async function transicionarActividadesVencidas(ahora: Date = new Date()): Promise<{
  procesadas: number
  omitidasPorSinParticipantes: number
  cierresIniciados: number
  archivadas: number
}> {
  const candidatas = await prisma.actividad.findMany({
    where: { estado: 'inscripcion' },
    include: { membresias: { select: { rol: true } } },
  })

  const vencidas = candidatas.filter((actividad) => fechaLimiteVencida(actividad, ahora))

  let procesadas = 0
  let omitidasPorSinParticipantes = 0

  for (const actividad of vencidas) {
    // Caso límite de §7.4: la fecha vence sin ningún participante. La
    // transición no ocurre y la actividad permanece en inscripción; no hay
    // mecanismo de aviso al organizador en este incremento (el alcance de
    // correo de nucleo §6.1 no lo contempla).
    if (!tieneParticipantes(actividad)) {
      omitidasPorSinParticipantes += 1
      continue
    }

    const cerrada = await prisma.$transaction((tx) =>
      escribirCierreInscripcion(tx, actividad.idActividad, { tipo: 'sistema' }),
    )
    // Si un cierre manual se adelantó, la actividad ya avanzó: no cuenta como
    // procesada por esta tarea.
    if (cerrada) procesadas += 1
  }

  let cierresIniciados = 0
  const enDesarrollo = await prisma.actividad.findMany({
    where: { estado: 'desarrollo' },
    select: { idActividad: true, fechaTermino: true },
  })
  for (const actividad of enDesarrollo.filter((a) => terminoVencido(a, ahora))) {
    const iniciado = await prisma.$transaction((tx) =>
      escribirInicioDeCierre(tx, actividad.idActividad, { tipo: 'sistema' }),
    )
    if (iniciado) cierresIniciados += 1
  }

  let archivadas = 0
  const enCierre = await prisma.actividad.findMany({
    where: { estado: 'cierre' },
    select: { idActividad: true, fechaTermino: true, plazoCierreDias: true },
  })
  for (const actividad of enCierre.filter((a) => plazoDeCierreVencido(a, ahora))) {
    const archivada = await prisma.$transaction((tx) =>
      escribirArchivado(tx, actividad.idActividad, { tipo: 'sistema' }),
    )
    if (archivada) archivadas += 1
  }

  return { procesadas, omitidasPorSinParticipantes, cierresIniciados, archivadas }
}

// Escritura y evento de Cierre → Archivada, mismo patrón condicional que las
// otras dos. Desde aquí la actividad es de solo lectura para todos (general
// §7.4): las capacidades de una archivada ya llegan sin acciones de
// escritura, no hace falta nada más.
async function escribirArchivado(
  tx: Prisma.TransactionClient,
  idActividad: string,
  actor: ActorTransicion,
): Promise<boolean> {
  const { count } = await tx.actividad.updateMany({
    where: { idActividad, estado: 'cierre' },
    data: { estado: 'archivada' },
  })
  if (count === 0) return false

  await registrarEvento(tx, {
    idActividad,
    tipoActor: actor.tipo,
    idUsuarioActor: actor.tipo === 'usuario' ? actor.idUsuario : null,
    tipoEvento: 'fase_avanzada',
    tipoEntidad: 'actividad',
    idEntidad: idActividad,
    datos: {
      faseOrigen: 'cierre',
      faseDestino: 'archivada',
      disparadoPor: actor.tipo,
    },
    categoria: 'estructura',
  })
  return true
}

// Escritura y evento de Desarrollo → Cierre, mismo patrón que
// escribirCierreInscripcion: condicional al estado de origen, para que un
// disparo manual tardío (la actividad ya avanzó, por ejemplo por la tarea
// de vencimiento) no repita la transición ni el evento.
async function escribirInicioDeCierre(
  tx: Prisma.TransactionClient,
  idActividad: string,
  actor: ActorTransicion,
): Promise<boolean> {
  const { count } = await tx.actividad.updateMany({
    where: { idActividad, estado: 'desarrollo' },
    data: { estado: 'cierre' },
  })
  if (count === 0) return false

  await registrarEvento(tx, {
    idActividad,
    tipoActor: actor.tipo,
    idUsuarioActor: actor.tipo === 'usuario' ? actor.idUsuario : null,
    tipoEvento: 'fase_avanzada',
    tipoEntidad: 'actividad',
    idEntidad: idActividad,
    datos: {
      faseOrigen: 'desarrollo',
      faseDestino: 'cierre',
      disparadoPor: actor.tipo,
    },
    categoria: 'estructura',
  })
  return true
}

// POST /api/actividades/{id}/cierre (docs/diseno-desarrollo-nucleo.md §7.4 y
// §7.7): inicia el periodo de cierre. Sin precondición, a diferencia de
// cerrarInscripcion (que exige al menos un participante). El único efecto
// implementado hoy es el cambio de fase: abrir calificación y evaluaciones,
// y caducar invitaciones pendientes (nucleo §7.4) no tienen qué hacer
// todavía porque esos módulos no existen; el otorgamiento de insignias ya
// no depende de este estado sino de la fecha de término
// (insignias.service.ts, función ventana()). La misma transición ocurre sola
// al terminar el día de término (transicionarActividadesVencidas); este
// disparo manual la adelanta.
export async function iniciarCierre(
  idActividad: string,
  idUsuarioActor: string,
  membresiaActor: MembresiaActor,
): Promise<ActividadConCapacidades> {
  const actividad = await cargarActividadConMembresiasYConfiguracion(idActividad)
  exigirAccion(
    membresiaActor,
    'iniciar_cierre',
    actividad.estado,
    'La actividad no está en desarrollo.',
  )

  const cerrada = await prisma.$transaction((tx) =>
    escribirInicioDeCierre(tx, idActividad, { tipo: 'usuario', idUsuario: idUsuarioActor }),
  )
  // Otro disparo ganó entre la lectura de arriba y la escritura: mismo caso
  // que cerrarInscripcion.
  if (!cerrada) throw new ErrorFaseNoPermiteAccion('La actividad no está en desarrollo.')

  return obtenerActividadPorId(idActividad, membresiaActor)
}

// POST /api/actividades/{id}/archivo (nucleo §7.4): adelanta Cierre →
// Archivada, que ocurre sola al vencer el plazo de cierre
// (transicionarActividadesVencidas). Desde ahí la actividad es de solo
// lectura, y el reconocimiento entre compañeros se aplica en ese momento
// (insignias.service.ts, ventana()).
export async function archivar(
  idActividad: string,
  idUsuarioActor: string,
  membresiaActor: MembresiaActor,
): Promise<ActividadConCapacidades> {
  const actividad = await cargarActividadConMembresiasYConfiguracion(idActividad)
  exigirAccion(membresiaActor, 'archivar', actividad.estado, 'La actividad no está en cierre.')

  const archivada = await prisma.$transaction((tx) =>
    escribirArchivado(tx, idActividad, { tipo: 'usuario', idUsuario: idUsuarioActor }),
  )
  // Otro disparo ganó entre la lectura de arriba y la escritura: mismo caso
  // que cerrarInscripcion.
  if (!archivada) throw new ErrorFaseNoPermiteAccion('La actividad no está en cierre.')

  return obtenerActividadPorId(idActividad, membresiaActor)
}

// PUT /api/actividades/{id}/configuracion/{funcion} (docs/diseno-desarrollo-nucleo.md
// §7.7 y general §6.2): fija el estado de una función. `estadoNuevo` ya
// llegó validado contra el catálogo de la función (validarDatosConfigurarFuncion).
// Antes del desarrollo el cambio es libre (configurar_funciones); desde el
// desarrollo y hasta el cierre se puede habilitar y, si la función no tiene
// datos, también deshabilitar o cambiar de modo (ajustar_funciones, P-17).
export async function configurarFuncion(
  idActividad: string,
  funcion: FuncionSeguimiento,
  estadoNuevo: string,
  idUsuarioActor: string,
  membresiaActor: MembresiaActor,
): Promise<ActividadConCapacidades> {
  await prisma.$transaction(async (tx) => {
    const actividad = await bloquearActividadParaConfiguracion(tx, idActividad)
    const enCurso = actividad.estado === 'desarrollo' || actividad.estado === 'cierre'

    const resultado = autorizar(
      contextoDe(membresiaActor),
      enCurso ? 'ajustar_funciones' : 'configurar_funciones',
      { estado: actividad.estado },
    )
    if (!resultado.concedido) {
      lanzarErrorDeAutorizacion(
        resultado.motivo,
        'La planificación no puede modificarse en esta etapa.',
      )
    }

    // Se relee dentro de la transacción: el estado anterior que se registra y
    // contra el que se evalúa el cambio es el que realmente hay.
    const actual = await tx.configuracionFuncion.findUnique({
      where: { idActividad_funcion: { idActividad, funcion } },
    })
    const estadoAnterior = actual?.estado ?? null

    if (enCurso) {
      const motivoDatos = await COMPROBADORES_DE_DATOS[funcion](tx, idActividad)
      const conDatos =
        funcion === 'espacio_equipo' ? await elementosEspacioConDatos(tx, idActividad) : undefined
      const evaluacion = evaluarCambioEnCurso(
        funcion,
        estadoAnterior,
        estadoNuevo,
        motivoDatos,
        conDatos,
      )
      if (!evaluacion.permitido) throw new ErrorFuncionConDatos(evaluacion.motivo)
    }

    await tx.configuracionFuncion.upsert({
      where: { idActividad_funcion: { idActividad, funcion } },
      update: { estado: estadoNuevo },
      create: { idActividad, funcion, estado: estadoNuevo },
    })

    await registrarEvento(tx, {
      idActividad,
      tipoActor: 'usuario',
      idUsuarioActor,
      tipoEvento: 'configuracion_modificada',
      tipoEntidad: 'configuracion_funcion',
      idEntidad: funcion,
      datos: { funcion, estadoAnterior, estadoNuevo },
      categoria: 'estructura',
    })
  })

  return obtenerActividadPorId(idActividad, membresiaActor)
}

export interface ActividadEditada extends ActividadConCapacidades {
  /** Calendarios que no se recalcularon al mover las fechas (se ajustaron a
   * mano o algo ya empezó): quien organiza debe revisarlos. Vacío si no se
   * movieron el inicio ni el término. */
  calendariosSinRecalcular: string[]
}

const CAMPOS_FECHA = [
  'fechaInicio',
  'fechaTermino',
  'fechaLimiteInscripcion',
  'plazoCierreDias',
] as const

// PATCH /api/actividades/{id}: los equipos esperados (configurar_funciones,
// antes del desarrollo: solo sirven para sugerir equipos) y las fechas (ajustar_fechas,
// hasta el cierre, con la regla de validarCambioDeFechas). Si se mueve el
// inicio o el término, los calendarios que dependen de ellos se recalculan
// en la misma transacción.
export async function editarActividad(
  idActividad: string,
  cambios: CambiosActividad,
  idUsuarioActor: string,
  membresiaActor: MembresiaActor,
  ahora: Date = new Date(),
): Promise<ActividadEditada> {
  const hoy = diaEnCDMX(ahora)
  let calendariosSinRecalcular: string[] = []

  await prisma.$transaction(async (tx) => {
    const actividad = await bloquearActividadParaConfiguracion(tx, idActividad)

    if (cambios.numeroEquiposEsperado !== undefined) {
      exigirAccion(
        membresiaActor,
        'configurar_funciones',
        actividad.estado,
        'Los equipos esperados ya no pueden modificarse: los equipos ya están formados.',
      )
    }

    const actuales: FechasActividad = {
      fechaInicio: aFechaCalendario(actividad.fechaInicio),
      fechaTermino: aFechaCalendario(actividad.fechaTermino),
      fechaLimiteInscripcion: aFechaCalendario(actividad.fechaLimiteInscripcion),
      plazoCierreDias: actividad.plazoCierreDias,
    }
    const cambiosFechas: Partial<FechasActividad> = {}
    for (const campo of CAMPOS_FECHA) {
      const valor = cambios[campo]
      if (valor === undefined) continue
      ;(cambiosFechas as Record<string, string | number>)[campo] =
        valor instanceof Date ? aFechaCalendario(valor) : valor
    }
    if (Object.keys(cambiosFechas).length > 0) {
      exigirAccion(
        membresiaActor,
        'ajustar_fechas',
        actividad.estado,
        'Las fechas ya no pueden modificarse: la actividad está archivada.',
      )
      const errores = validarCambioDeFechas(actuales, cambiosFechas, actividad.estado, hoy)
      if (Object.keys(errores).length > 0) throw new ErrorValidacion(errores)
    }

    const nuevas = { ...actuales, ...cambiosFechas }
    const antes: Record<string, string | number> = {}
    const despues: Record<string, string | number> = {}
    const registrar = (campo: string, anterior: string | number, nuevo?: string | number) => {
      if (nuevo === undefined || nuevo === anterior) return
      antes[campo] = anterior
      despues[campo] = nuevo
    }
    registrar(
      'numeroEquiposEsperado',
      actividad.numeroEquiposEsperado,
      cambios.numeroEquiposEsperado,
    )
    for (const campo of CAMPOS_FECHA) registrar(campo, actuales[campo], cambiosFechas[campo])
    if (Object.keys(despues).length === 0) return

    await tx.actividad.update({
      where: { idActividad },
      data: {
        numeroEquiposEsperado: cambios.numeroEquiposEsperado,
        fechaInicio: parsearFechaCalendario(nuevas.fechaInicio),
        fechaTermino: parsearFechaCalendario(nuevas.fechaTermino),
        fechaLimiteInscripcion: parsearFechaCalendario(nuevas.fechaLimiteInscripcion),
        plazoCierreDias: nuevas.plazoCierreDias,
      },
    })

    if (
      nuevas.fechaInicio !== actuales.fechaInicio ||
      nuevas.fechaTermino !== actuales.fechaTermino
    ) {
      calendariosSinRecalcular = await recalcularCalendariosDeActividad(
        tx,
        idActividad,
        actuales,
        nuevas,
        hoy,
      )
    }

    await registrarEvento(tx, {
      idActividad,
      tipoActor: 'usuario',
      idUsuarioActor,
      tipoEvento: 'actividad_modificada',
      tipoEntidad: 'actividad',
      idEntidad: idActividad,
      datos: { antes, despues, calendariosSinRecalcular },
      categoria: 'estructura',
    })
  })

  const actividad = await obtenerActividadPorId(idActividad, membresiaActor)
  return { ...actividad, calendariosSinRecalcular }
}

// PUT /api/actividades/{id}/formacion/limites (nucleo §8.8, P-27): tamaño mínimo
// y máximo de un equipo, ajuste de la función formacion_equipos. Es un cambio
// de configuración, así que sigue la regla de configurar_funciones (antes del
// desarrollo). El máximo lo aplica Equipos a todos; el mínimo solo advierte.
export async function fijarLimitesEquipo(
  idActividad: string,
  cambios: CambiosLimitesEquipo,
  idUsuarioActor: string,
  membresiaActor: MembresiaActor,
): Promise<ActividadConCapacidades> {
  await prisma.$transaction(async (tx) => {
    const actividad = await bloquearActividadParaConfiguracion(tx, idActividad)
    exigirAccion(
      membresiaActor,
      'configurar_funciones',
      actividad.estado,
      'Los límites de los equipos no pueden modificarse en esta etapa.',
    )

    const antes = { minimo: actividad.tamanoMinimoEquipo, maximo: actividad.tamanoMaximoEquipo }
    const despues = {
      minimo: cambios.minimo === undefined ? antes.minimo : cambios.minimo,
      maximo: cambios.maximo === undefined ? antes.maximo : cambios.maximo,
    }
    if (despues.minimo !== null && despues.maximo !== null && despues.minimo > despues.maximo) {
      throw new ErrorValidacion({ minimo: 'El mínimo no puede ser mayor que el máximo.' })
    }

    if (despues.minimo !== antes.minimo || despues.maximo !== antes.maximo) {
      await tx.actividad.update({
        where: { idActividad },
        data: { tamanoMinimoEquipo: despues.minimo, tamanoMaximoEquipo: despues.maximo },
      })
      await registrarEvento(tx, {
        idActividad,
        tipoActor: 'usuario',
        idUsuarioActor,
        tipoEvento: 'configuracion_modificada',
        tipoEntidad: 'configuracion_funcion',
        idEntidad: 'formacion_equipos',
        datos: { funcion: 'formacion_equipos', campo: 'limites_de_tamano', antes, despues },
        categoria: 'estructura',
      })
    }
  })

  return obtenerActividadPorId(idActividad, membresiaActor)
}

// PUT /api/actividades/{id}/coorganizadores/{idUsuario} (docs/diseno-desarrollo-nucleo.md
// §7.6 y §7.7): agrega o promueve. Un participante promovido conserva su
// lugar en un equipo (general §7.3, quien organiza puede integrar uno). Retirar
// el rol (DELETE) queda fuera del incremento de Equipos.
export async function agregarOPromoverCoorganizador(
  idActividad: string,
  idUsuarioObjetivo: string,
  permisosSolicitados: PermisoCoorganizador[] | undefined,
  idUsuarioActor: string,
  membresiaActor: MembresiaActor,
): Promise<ActividadConCapacidades> {
  const actividad = await cargarActividadConMembresiasYConfiguracion(idActividad)

  const resultado = autorizar(contextoDe(membresiaActor), 'agregar_coorganizador', {
    estado: actividad.estado,
  })
  if (!resultado.concedido) {
    lanzarErrorDeAutorizacion(resultado.motivo, 'No puedes agregar co-organizadores en esta etapa.')
  }

  const usuarioObjetivo = await prisma.usuario.findUnique({
    where: { idUsuario: idUsuarioObjetivo },
  })
  if (!usuarioObjetivo) throw new ErrorUsuarioNoEncontrado()

  const membresiaObjetivoExistente = await prisma.membresia.findUnique({
    where: { idActividad_idUsuario: { idActividad, idUsuario: idUsuarioObjetivo } },
  })
  // Toda actividad tiene exactamente una membresía de organizador (general
  // §4.6): promover al organizador mismo la dejaría sin ninguna.
  if (membresiaObjetivoExistente?.rol === 'organizador') throw new ErrorOrganizadorUnico()

  // Un conjunto, no una lista: la llave de permisos_coorganizador es
  // (membresía, permiso), así que un permiso repetido en la petición haría
  // fallar el insert con un 500 en vez de significar lo mismo que uno solo.
  const permisos = [...new Set(permisosSolicitados ?? PERMISOS_COORGANIZADOR_POR_DEFECTO)]

  await prisma.$transaction(async (tx) => {
    const membresiaFinal = await tx.membresia.upsert({
      where: { idActividad_idUsuario: { idActividad, idUsuario: idUsuarioObjetivo } },
      update: { rol: 'co_organizador', estado: 'activa' },
      create: {
        idActividad,
        idUsuario: idUsuarioObjetivo,
        rol: 'co_organizador',
        estado: 'activa',
      },
    })

    // Reemplaza el conjunto completo en vez de aplicar un diff: PUT es la
    // operación idempotente de nucleo §3.1 ("aplica actualizaciones
    // parciales" es PATCH; esta ruta fija el conjunto final de permisos).
    await tx.permisoCoorganizadorMembresia.deleteMany({
      where: { idMembresia: membresiaFinal.idMembresia },
    })
    await tx.permisoCoorganizadorMembresia.createMany({
      data: permisos.map((permiso) => ({ idMembresia: membresiaFinal.idMembresia, permiso })),
    })

    await registrarEvento(tx, {
      idActividad,
      tipoActor: 'usuario',
      idUsuarioActor,
      tipoEvento: 'co_organizador_modificado',
      tipoEntidad: 'membresia',
      idEntidad: membresiaFinal.idMembresia,
      datos: { idUsuario: idUsuarioObjetivo, permisos },
      categoria: 'estructura',
    })
  })

  return obtenerActividadPorId(idActividad, membresiaActor)
}

// ---------------------------------------------------------------------------
// Lo que otros módulos necesitan saber de una actividad y sus miembros. Es la
// única puerta: el módulo de insignias no consulta membresías por su cuenta
// (docs/diseno-desarrollo-general.md §3.4, regla de frontera).
// ---------------------------------------------------------------------------

export interface MembresiaEnActividad {
  idMembresia: string
  idActividad: string
  idUsuario: string
  rol: RolMembresia
  actividad: {
    nombre: string
    estado: EstadoActividad
    fechaTermino: Date
    plazoCierreDias: number
  }
}

/** Membresía activa del usuario en la actividad. Si no existe —o la
 * actividad no existe— lanza el mismo error en ambos casos. */
export async function obtenerMembresiaActiva(
  idUsuario: string,
  idActividad: string,
): Promise<MembresiaEnActividad> {
  const membresia = await prisma.membresia.findFirst({
    where: { idUsuario, idActividad, estado: 'activa' },
    include: {
      actividad: {
        select: { nombre: true, estado: true, fechaTermino: true, plazoCierreDias: true },
      },
    },
  })
  if (!membresia) throw new ErrorActividadNoEncontrada()
  return membresia
}

export interface ParticipanteDeActividad {
  idMembresia: string
  idUsuario: string
  nombre: string
  rol: RolActividad
  fechaUnion: string
}

// Miembros activos con rol participante, que son quienes hacen el trabajo y
// a quienes se reconoce. Organizador y co-organizadores no entran: no
// pertenecen a un equipo (docs/diseno-desarrollo-general.md §7.3, "El
// organizador no integra un equipo").
export async function listarParticipantes(
  idActividad: string,
  cliente: Prisma.TransactionClient = prisma,
): Promise<ParticipanteDeActividad[]> {
  const membresias = await cliente.membresia.findMany({
    where: { idActividad, estado: 'activa', rol: 'participante' },
    include: { usuario: { select: { nombre: true, apellidoPaterno: true } } },
    orderBy: { fechaUnion: 'asc' },
  })
  return membresias.map((m) => ({
    idMembresia: m.idMembresia,
    idUsuario: m.idUsuario,
    nombre: `${m.usuario.nombre} ${m.usuario.apellidoPaterno}`.trim(),
    rol: ROL_POR_ROL_MEMBRESIA[m.rol],
    fechaUnion: m.fechaUnion.toISOString(),
  }))
}

// ---------------------------------------------------------------------------
// Lo que Equipos necesita de Actividades (docs/diseno-desarrollo-nucleo.md
// §8): sus tablas son de este módulo y Equipos no las consulta.
// ---------------------------------------------------------------------------

export type MembresiaActor = MembresiaConPermisos & { idMembresia: string }

/** Membresía del usuario en la actividad, activa o no, con sus permisos, o
 * null si no es miembro. Sirve a las rutas que no cuelgan de la actividad
 * (/equipos/{id}), donde no corre cargarContextoActividad; el llamador decide
 * qué responder a un no miembro. */
export async function buscarMembresiaConPermisos(
  idUsuario: string,
  idActividad: string,
): Promise<MembresiaActor | null> {
  return prisma.membresia.findUnique({
    where: { idActividad_idUsuario: { idActividad, idUsuario } },
    include: { permisos: true },
  })
}

export interface MiembroDeActividad {
  idMembresia: string
  idUsuario: string
  nombre: string
  rol: RolActividad
  activa: boolean
}

/** Todas las membresías de la actividad, de cualquier rol y estado, en orden
 * de incorporación. Quien integra un equipo puede ser organizador,
 * co-organizador o participante (general §7.3). */
export async function listarMiembros(
  idActividad: string,
  cliente: Prisma.TransactionClient = prisma,
): Promise<MiembroDeActividad[]> {
  const membresias = await cliente.membresia.findMany({
    where: { idActividad },
    include: { usuario: { select: { nombre: true, apellidoPaterno: true } } },
    orderBy: { fechaUnion: 'asc' },
  })
  return membresias.map((m) => ({
    idMembresia: m.idMembresia,
    idUsuario: m.idUsuario,
    nombre: `${m.usuario.nombre} ${m.usuario.apellidoPaterno}`.trim(),
    rol: ROL_POR_ROL_MEMBRESIA[m.rol],
    activa: m.estado === 'activa',
  }))
}

export interface ActividadParaEquipos {
  idActividad: string
  estado: EstadoActividad
  formacionEquipos: EstadoFormacionEquipos | undefined
  numeroEquiposEsperado: number
  limites: { minimo: number | null; maximo: number | null }
}

/** Tamaño mínimo y máximo de un equipo (P-27); nulo, sin límite. */
export async function obtenerLimitesEquipo(
  idActividad: string,
  cliente: Prisma.TransactionClient = prisma,
): Promise<{ minimo: number | null; maximo: number | null }> {
  const actividad = await cliente.actividad.findUniqueOrThrow({
    where: { idActividad },
    select: { tamanoMinimoEquipo: true, tamanoMaximoEquipo: true },
  })
  return { minimo: actividad.tamanoMinimoEquipo, maximo: actividad.tamanoMaximoEquipo }
}

/** Formación (INT-01, módulo Formación): las membresías activas de una
 * persona con el nombre y la fase de cada actividad. "Mi formación" las usa
 * para juntar los cursos que le asignaron en sus actividades. */
export async function listarMembresiasParaFormacion(idUsuario: string): Promise<
  {
    idMembresia: string
    rol: RolMembresia
    idActividad: string
    nombre: string
    estado: EstadoActividad
  }[]
> {
  const filas = await prisma.membresia.findMany({
    where: { idUsuario, estado: 'activa' },
    select: {
      idMembresia: true,
      rol: true,
      actividad: { select: { idActividad: true, nombre: true, estado: true } },
    },
    orderBy: { fechaUnion: 'desc' },
  })
  return filas.map((f) => ({
    idMembresia: f.idMembresia,
    rol: f.rol,
    idActividad: f.actividad.idActividad,
    nombre: f.actividad.nombre,
    estado: f.actividad.estado,
  }))
}

/** Formación de una actividad (INT-01, módulo Formación). Toma la fila de la
 * actividad con FOR UPDATE y relee su fase y la membresía activa de quien
 * actúa: autorizar con lo leído antes del candado podría dejar pasar una
 * escritura después de que la actividad se archivó o de que a esa persona le
 * quitaron el permiso. Responde 404, como cargarContextoActividad, si la
 * membresía ya no está activa. */
export async function bloquearActividadParaFormacion(
  tx: Prisma.TransactionClient,
  idActividad: string,
  idMembresia: string,
): Promise<{ estado: EstadoActividad; membresia: MembresiaConPermisos & { idMembresia: string } }> {
  await tx.$queryRaw`SELECT 1 FROM actividades WHERE id_actividad = ${idActividad} FOR UPDATE`
  const actividad = await tx.actividad.findUniqueOrThrow({
    where: { idActividad },
    select: { estado: true },
  })
  const membresia = await tx.membresia.findFirst({
    where: { idMembresia, idActividad, estado: 'activa' },
    include: { permisos: true },
  })
  if (!membresia) throw new ErrorActividadNoEncontrada()
  return { estado: actividad.estado, membresia }
}

/** Lee la actividad y toma su fila con FOR UPDATE. Toda escritura de Equipos
 * empieza aquí: serializa las escrituras de una misma actividad, de modo que
 * "nadie queda sin equipo" y la transición automática se evalúan sobre un
 * estado que ninguna otra petición está cambiando a la vez. */
export async function bloquearActividadParaEquipos(
  tx: Prisma.TransactionClient,
  idActividad: string,
): Promise<ActividadParaEquipos> {
  await tx.$queryRaw`SELECT 1 FROM actividades WHERE id_actividad = ${idActividad} FOR UPDATE`
  const actividad = await tx.actividad.findUniqueOrThrow({
    where: { idActividad },
    include: { configuracion: true },
  })
  return {
    idActividad,
    estado: actividad.estado,
    formacionEquipos: estadoFormacionEquipos(actividad.configuracion),
    numeroEquiposEsperado: actividad.numeroEquiposEsperado,
    limites: { minimo: actividad.tamanoMinimoEquipo, maximo: actividad.tamanoMaximoEquipo },
  }
}

/** Formación → Desarrollo (nucleo §7.4). Devuelve false, sin escribir nada,
 * si la actividad ya no estaba en formación: una transición no se ejecuta dos
 * veces ni se ejecuta desde otra fase. `motivo` distingue las automáticas. */
export async function avanzarAFaseDesarrollo(
  tx: Prisma.TransactionClient,
  idActividad: string,
  actor: ActorTransicion,
  motivo?: string,
): Promise<boolean> {
  const { count } = await tx.actividad.updateMany({
    where: { idActividad, estado: 'formacion_equipos' },
    data: { estado: 'desarrollo' },
  })
  if (count === 0) return false

  await registrarEvento(tx, {
    idActividad,
    tipoActor: actor.tipo,
    idUsuarioActor: actor.tipo === 'usuario' ? actor.idUsuario : null,
    tipoEvento: 'fase_avanzada',
    tipoEntidad: 'actividad',
    idEntidad: idActividad,
    datos: {
      faseOrigen: 'formacion_equipos',
      faseDestino: 'desarrollo',
      disparadoPor: actor.tipo,
      ...(motivo ? { motivo } : {}),
    },
    categoria: 'estructura',
  })
  return true
}
