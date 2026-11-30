import type { FuenteOtorgamiento } from '@prisma/client'
import {
  CATEGORIAS_INSIGNIA,
  type CategoriaInsignia,
  PUNTOS_POR_FUENTE,
  personasReconocibles,
} from '@plataforma/shared'
import { prisma } from '../../data/prisma.js'
import { ErrorFueraDePlazo, ErrorSinPermiso, ErrorValidacion } from '../../errores.js'
import {
  listarParticipantes,
  obtenerMembresiaActiva,
  type MembresiaEnActividad,
  type RolActividad,
} from '../actividades/actividades.service.js'
import {
  listarIntegrantesDeEquipo,
  listarEquipos,
  obtenerIdEquipoDeMembresia,
} from '../equipos/equipos.service.js'

/*
 * Reglas del otorgamiento (docs/concepto-producto.md §6 y
 * docs/diseno-desarrollo-general.md §4.6). Viven aquí y no en el esquema
 * porque ninguna es expresable como restricción de unicidad: el presupuesto
 * cuenta receptores distintos, la pertenencia a la misma actividad cruza dos
 * membresías, y la ventana de tiempo depende de fechas de la actividad.
 *
 * Los "compañeros" de un participante son los integrantes de su propio
 * equipo (concepto §6, 4.6 del general); el presupuesto se calcula sobre ese
 * conjunto — ver companerosDe() abajo. Quien organiza o co-organiza no tiene
 * este límite y ve a todos los participantes de la actividad: su papel es
 * compensar a quien los pares no vieron (concepto §6), y eso solo funciona
 * mirando la actividad completa, no un equipo a la vez.
 */

const DIA_EN_MS = 24 * 60 * 60 * 1000
const LARGO_MAXIMO_FRASE = 140

export interface ReconocimientoEntrada {
  idMembresiaReceptor: string
  categoria: string
  frase: string
}

export interface ReconocimientoPropio {
  idMembresiaReceptor: string
  categoria: CategoriaInsignia
  frase: string
}

export interface ReconocimientoRecibido {
  categoria: CategoriaInsignia
  frase: string
  puntos: number
  fuente: FuenteOtorgamiento
}

/** Lo recibido visto desde el perfil: cruza actividades, así que cada frase
 * dice de cuál salió. Sigue sin autor (concepto §6, "El perfil"). */
export interface ReconocimientoEnPerfil extends ReconocimientoRecibido {
  fecha: string
  actividad: { id: string; nombre: string }
}

export interface ReconocimientoRecibidoConAutor extends ReconocimientoRecibido {
  otorgadoPor: string | null
}

export interface ContextoReconocimiento {
  actividad: { id: string; nombre: string }
  rol: RolActividad
  idMembresiaActor: string
  /** Con el nombre de su equipo, para agrupar la lista de quien organiza
   * (nulo si no tiene equipo). */
  companeros: { idMembresia: string; nombre: string; equipo: string | null }[]
  /** A cuánta gente puede reconocer. Null para organizador y co-organizador,
   * que no tienen presupuesto: su papel es compensar a quien los pares no
   * vieron, no competir con ellos. */
  presupuesto: number | null
  /** Último día del plazo de cierre (`fecha_termino + plazo_cierre_dias`).
   * Hasta entonces se puede editar, salvo que la actividad se archive antes. */
  fechaLimite: string
  /** Si hoy se puede reconocer. Abre con el estado `cierre` o al llegar
   * `fecha_termino`, lo que ocurra primero, y cierra al vencer `fechaLimite`
   * o al archivarse la actividad. Ver `ventana`. */
  abierto: boolean
  /** Si lo guardado ya se aplicó y es visible para quien lo recibió: pasada
   * `fechaLimite` o con la actividad archivada. */
  aplicados: boolean
}

// Solo el estado y las dos fechas que deciden la ventana: así sirve igual para
// la actividad de una membresía y para la que viene seleccionada en una
// consulta más chica.
type FechasDeCierre = Pick<
  MembresiaEnActividad['actividad'],
  'estado' | 'fechaTermino' | 'plazoCierreDias'
>

function fechaLimiteDe(actividad: FechasDeCierre): Date {
  return new Date(actividad.fechaTermino.getTime() + actividad.plazoCierreDias * DIA_EN_MS)
}

// Las fechas de la actividad son de calendario (YYYY-MM-DD guardadas a
// medianoche UTC). El término cuenta desde el inicio de ese día y el límite
// hasta el final del suyo, para que "cierra el 14" incluya el 14 completo.
//
// La ventana atiende al estado y a las fechas a la vez
// (docs/diseno-desarrollo-insignias.md §3.5). Abre en cuanto la actividad está
// en `cierre` —quien organiza puede iniciarlo antes de la fecha de término— o
// al llegar esa fecha, mientras la transición a cierre no exista. Termina al
// vencer el plazo o al archivarse, lo que ocurra primero: el plazo sigue
// mandando aunque el estado no haya avanzado, para que un retraso de la tarea
// programada nunca deje el ritual abierto de más (§7.5 del núcleo).
function ventana(actividad: FechasDeCierre, ahora: Date) {
  const inicio = actividad.fechaTermino.getTime()
  const fin = fechaLimiteDe(actividad).getTime() + DIA_EN_MS - 1
  const t = ahora.getTime()
  const aplicados = actividad.estado === 'archivada' || t > fin
  const comenzo = actividad.estado === 'cierre' || t >= inicio
  return { abierto: comenzo && !aplicados, aplicados }
}

function fuenteDe(rol: RolActividad): 'par' | 'organizador' {
  // Co-organizadores tienen los mismos permisos de otorgamiento que el
  // organizador (docs/diseno-desarrollo-general.md §7.3) y su reconocimiento
  // vale lo mismo: modera la popularidad, no participa de ella.
  return rol === 'participante' ? 'par' : 'organizador'
}

function esCategoria(valor: string): valor is CategoriaInsignia {
  return (CATEGORIAS_INSIGNIA as readonly string[]).includes(valor)
}

// Quién cuenta como "compañero" reconocible. Para un participante, los
// demás integrantes de su propio equipo (concepto §6); sin equipo todavía
// (p. ej. en formación, o nunca se le asignó uno), ninguno — no hay de
// dónde sacar compañeros si no hay equipo. Para quien organiza o
// co-organiza, toda la actividad (ver el porqué en el comentario de
// arriba del archivo). Solo cuentan participantes en ambos casos: igual que
// antes de Equipos, alguien que organiza o co-organiza no es "compañero"
// reconocible aunque integre el mismo equipo.
async function companerosDe(
  membresia: MembresiaEnActividad,
  rol: RolActividad,
  idActividad: string,
): Promise<{ idMembresia: string; nombre: string; equipo: string | null }[]> {
  if (rol !== 'participante') {
    const [participantes, { equipos }] = await Promise.all([
      listarParticipantes(idActividad),
      listarEquipos(idActividad, membresia.idMembresia),
    ])
    const equipoDe = new Map<string, string>()
    for (const equipo of equipos) {
      for (const integrante of equipo.integrantes)
        equipoDe.set(integrante.idMembresia, equipo.nombre)
    }
    return participantes
      .filter((p) => p.idMembresia !== membresia.idMembresia)
      .map(({ idMembresia, nombre }) => ({
        idMembresia,
        nombre,
        equipo: equipoDe.get(idMembresia) ?? null,
      }))
  }

  const idEquipo = await obtenerIdEquipoDeMembresia(membresia.idMembresia)
  if (!idEquipo) return []
  const integrantes = await listarIntegrantesDeEquipo(idEquipo, idActividad)
  return integrantes
    .filter((i) => i.rol === 'participante' && i.idMembresia !== membresia.idMembresia)
    .map(({ idMembresia, nombre }) => ({ idMembresia, nombre, equipo: null }))
}

export async function contextoDeReconocimiento(
  idUsuario: string,
  idActividad: string,
  ahora = new Date(),
): Promise<ContextoReconocimiento> {
  const membresia = await obtenerMembresiaActiva(idUsuario, idActividad)
  const rol = rolDe(membresia)
  const companeros = await companerosDe(membresia, rol, idActividad)

  const { abierto, aplicados } = ventana(membresia.actividad, ahora)

  return {
    actividad: { id: idActividad, nombre: membresia.actividad.nombre },
    rol,
    idMembresiaActor: membresia.idMembresia,
    companeros,
    // companeros ya excluye a quien reconoce; +1 restaura el tamaño del
    // equipo (o de la actividad, para quien organiza) que personasReconocibles
    // espera, que a su vez descuenta esa misma persona.
    presupuesto: rol === 'participante' ? personasReconocibles(companeros.length + 1) : null,
    fechaLimite: fechaLimiteDe(membresia.actividad).toISOString().slice(0, 10),
    abierto,
    aplicados,
  }
}

function rolDe(membresia: MembresiaEnActividad): RolActividad {
  return membresia.rol === 'co_organizador' ? 'co-organizador' : membresia.rol
}

export async function listarMisReconocimientos(
  idUsuario: string,
  idActividad: string,
): Promise<ReconocimientoPropio[]> {
  const membresia = await obtenerMembresiaActiva(idUsuario, idActividad)
  const filas = await prisma.insigniaOtorgada.findMany({
    where: { idMembresiaOtorgante: membresia.idMembresia },
    orderBy: { fecha: 'asc' },
  })
  return filas.map((f) => ({
    idMembresiaReceptor: f.idMembresiaReceptor,
    categoria: f.categoria as CategoriaInsignia,
    frase: f.frase,
  }))
}

/**
 * Reemplaza el conjunto completo de reconocimientos del actor en la actividad.
 * Es un guardado de borrador, no un alta: hasta el fin del cierre se puede
 * volver a mandar la lista entera y queda esa. Por eso el endpoint es PUT.
 */
export async function guardarMisReconocimientos(
  idUsuario: string,
  idActividad: string,
  entradas: ReconocimientoEntrada[],
  ahora = new Date(),
): Promise<ReconocimientoPropio[]> {
  const membresia = await obtenerMembresiaActiva(idUsuario, idActividad)
  const { abierto, aplicados } = ventana(membresia.actividad, ahora)

  if (aplicados) {
    throw new ErrorFueraDePlazo(
      'El periodo de cierre terminó: los reconocimientos ya se aplicaron.',
    )
  }
  if (!abierto) {
    throw new ErrorFueraDePlazo('Los reconocimientos se dan al terminar la actividad, no antes.')
  }

  const rol = rolDe(membresia)
  const companeros = await companerosDe(membresia, rol, idActividad)
  const receptoresValidos = new Set(companeros.map((c) => c.idMembresia))

  const detallePorCampo: Record<string, string> = {}
  const vistos = new Set<string>()
  const validadas: ReconocimientoPropio[] = []

  entradas.forEach((entrada, i) => {
    const clave = `reconocimientos[${i}]`
    if (!receptoresValidos.has(entrada.idMembresiaReceptor)) {
      // Cubre tres casos con un solo mensaje: no es de esta actividad, no es
      // participante, o es el propio actor. Distinguirlos no ayuda a quien
      // usa la interfaz, que nunca los ve, y sí revela membresías ajenas.
      detallePorCampo[`${clave}.idMembresiaReceptor`] =
        'No es un compañero al que puedas reconocer.'
      return
    }
    if (!esCategoria(entrada.categoria)) {
      detallePorCampo[`${clave}.categoria`] = 'Categoría desconocida.'
      return
    }
    const frase = typeof entrada.frase === 'string' ? entrada.frase.trim() : ''
    if (!frase) {
      detallePorCampo[`${clave}.frase`] = 'Cada reconocimiento lleva una frase.'
      return
    }
    if (frase.length > LARGO_MAXIMO_FRASE) {
      detallePorCampo[`${clave}.frase`] =
        `La frase no puede pasar de ${LARGO_MAXIMO_FRASE} caracteres.`
      return
    }
    const duplicado = `${entrada.idMembresiaReceptor}::${entrada.categoria}`
    if (vistos.has(duplicado)) {
      detallePorCampo[`${clave}.categoria`] =
        'La misma insignia no se da dos veces a la misma persona.'
      return
    }
    vistos.add(duplicado)
    validadas.push({
      idMembresiaReceptor: entrada.idMembresiaReceptor,
      categoria: entrada.categoria,
      frase,
    })
  })

  if (rol === 'participante') {
    // companeros ya excluye al actor; +1 restaura el tamaño del equipo que
    // personasReconocibles espera (ver el comentario en contextoDeReconocimiento).
    const presupuesto = personasReconocibles(companeros.length + 1)
    const receptores = new Set(validadas.map((v) => v.idMembresiaReceptor)).size
    if (receptores > presupuesto) {
      detallePorCampo.reconocimientos =
        presupuesto === 1
          ? `Puedes reconocer a una sola persona; elegiste a ${receptores}.`
          : `Puedes reconocer a ${presupuesto} compañeros como máximo; elegiste a ${receptores}.`
    }
  }

  if (Object.keys(detallePorCampo).length > 0) throw new ErrorValidacion(detallePorCampo)

  const fuente = fuenteDe(rol)
  const puntos = PUNTOS_POR_FUENTE[fuente]

  await prisma.$transaction([
    prisma.insigniaOtorgada.deleteMany({ where: { idMembresiaOtorgante: membresia.idMembresia } }),
    prisma.insigniaOtorgada.createMany({
      data: validadas.map((v) => ({
        categoria: v.categoria,
        idMembresiaOtorgante: membresia.idMembresia,
        idMembresiaReceptor: v.idMembresiaReceptor,
        fuente,
        puntos,
        frase: v.frase,
      })),
    }),
  ])

  return validadas
}

/**
 * Lo que el actor recibió en la actividad, sin autoría. Solo después de que
 * el cierre termine: revelar durante la ventana lo que otros dieron invita a
 * responder en especie, que es justo lo que el anonimato quiere evitar.
 */
export async function listarRecibidos(
  idUsuario: string,
  idActividad: string,
  ahora = new Date(),
): Promise<{ aplicados: boolean; fechaLimite: string; reconocimientos: ReconocimientoRecibido[] }> {
  const membresia = await obtenerMembresiaActiva(idUsuario, idActividad)
  const { aplicados } = ventana(membresia.actividad, ahora)
  const fechaLimite = fechaLimiteDe(membresia.actividad).toISOString().slice(0, 10)

  if (!aplicados) return { aplicados, fechaLimite, reconocimientos: [] }

  const filas = await prisma.insigniaOtorgada.findMany({
    where: { idMembresiaReceptor: membresia.idMembresia },
    orderBy: [{ categoria: 'asc' }, { fecha: 'asc' }],
  })
  return {
    aplicados,
    fechaLimite,
    reconocimientos: filas.map((f) => ({
      categoria: f.categoria as CategoriaInsignia,
      frase: f.frase,
      puntos: f.puntos,
      fuente: f.fuente,
    })),
  }
}

/**
 * Lo que recibió un participante concreto, con autoría, para quien organiza.
 * Disponible en cualquier momento: la validación ligera del organizador
 * ocurre durante la ventana, no después (concepto §6).
 */
export async function listarRecibidosDeParticipante(
  idUsuarioActor: string,
  idActividad: string,
  idMembresiaParticipante: string,
): Promise<{
  participante: { idMembresia: string; idUsuario: string; nombre: string }
  reconocimientos: ReconocimientoRecibidoConAutor[]
}> {
  const membresia = await obtenerMembresiaActiva(idUsuarioActor, idActividad)
  if (rolDe(membresia) === 'participante') {
    throw new ErrorSinPermiso('Solo quien organiza puede ver lo que recibieron los participantes.')
  }

  const participantes = await listarParticipantes(idActividad)
  const participante = participantes.find((p) => p.idMembresia === idMembresiaParticipante)
  if (!participante) throw new ErrorSinPermiso('Esa persona no participa en esta actividad.')

  const filas = await prisma.insigniaOtorgada.findMany({
    where: { idMembresiaReceptor: idMembresiaParticipante },
    include: {
      otorgante: { include: { usuario: { select: { nombre: true, apellidoPaterno: true } } } },
    },
    orderBy: [{ categoria: 'asc' }, { fecha: 'asc' }],
  })

  return {
    participante: {
      idMembresia: participante.idMembresia,
      idUsuario: participante.idUsuario,
      nombre: participante.nombre,
    },
    reconocimientos: filas.map((f) => ({
      categoria: f.categoria as CategoriaInsignia,
      frase: f.frase,
      puntos: f.puntos,
      fuente: f.fuente,
      otorgadoPor: f.otorgante
        ? `${f.otorgante.usuario.nombre} ${f.otorgante.usuario.apellidoPaterno}`.trim()
        : null,
    })),
  }
}

/**
 * Acumulado del usuario por categoría, sumando solo actividades cuyo cierre
 * ya terminó. Es un cálculo, no una columna (docs/diseno-desarrollo-general.md
 * §4.5, "rango visible de un usuario").
 */
export async function acumuladoDeUsuario(
  idUsuario: string,
  ahora = new Date(),
): Promise<Partial<Record<CategoriaInsignia, number>>> {
  const filas = await prisma.insigniaOtorgada.findMany({
    where: { receptor: { idUsuario } },
    include: {
      receptor: {
        include: {
          actividad: { select: { estado: true, fechaTermino: true, plazoCierreDias: true } },
        },
      },
    },
  })

  const acumulado: Partial<Record<CategoriaInsignia, number>> = {}
  for (const fila of filas) {
    if (!ventana(fila.receptor.actividad, ahora).aplicados) continue
    const categoria = fila.categoria as CategoriaInsignia
    acumulado[categoria] = (acumulado[categoria] ?? 0) + fila.puntos
  }
  return acumulado
}

/**
 * Todo lo que el usuario ha recibido en actividades cuyo cierre ya terminó,
 * para abrir una insignia desde el perfil. Es el mismo filtro que el
 * acumulado: lo que todavía no se aplicó no existe para quien lo recibe.
 */
export async function listarRecibidosEnPerfil(
  idUsuario: string,
  ahora = new Date(),
): Promise<ReconocimientoEnPerfil[]> {
  const filas = await prisma.insigniaOtorgada.findMany({
    where: { receptor: { idUsuario } },
    include: {
      receptor: {
        include: {
          actividad: {
            select: {
              idActividad: true,
              nombre: true,
              estado: true,
              fechaTermino: true,
              plazoCierreDias: true,
            },
          },
        },
      },
    },
    orderBy: [{ fecha: 'desc' }],
  })

  return filas
    .filter((fila) => ventana(fila.receptor.actividad, ahora).aplicados)
    .map((fila) => ({
      categoria: fila.categoria as CategoriaInsignia,
      frase: fila.frase,
      puntos: fila.puntos,
      fuente: fila.fuente,
      fecha: fila.fecha.toISOString(),
      actividad: {
        id: fila.receptor.actividad.idActividad,
        nombre: fila.receptor.actividad.nombre,
      },
    }))
}
