import type {
  ElementoConCalendario,
  EntregasDePeriodo,
  EstadoPeriodo,
  FuncionSeguimiento,
  Periodicidad,
  PeriodoReporte,
} from '@plataforma/shared'
import type { Actividad, VistaPreviaActividad } from './tipos'

const BASE_URL = import.meta.env.VITE_API_URL ?? ''

export class ErrorActividad extends Error {
  /** Un mensaje por campo cuando el servidor rechaza datos (400). */
  readonly detallePorCampo?: Record<string, string>
  /** La actividad en la que ya se está, al intentar unirse con su clave. */
  readonly idActividad?: string

  constructor(mensaje: string, detallePorCampo?: Record<string, string>, idActividad?: string) {
    super(mensaje)
    this.detallePorCampo = detallePorCampo
    this.idActividad = idActividad
  }
}

// Los errores de la clave: el mensaje del servidor y, si ya se está en la
// actividad, cuál es, para ofrecer abrirla.
async function errorDeClave(respuesta: Response, mensajePorDefecto: string) {
  try {
    const cuerpo = (await respuesta.json()) as {
      mensaje?: string
      datos?: { idActividad?: string }
    }
    return new ErrorActividad(
      cuerpo.mensaje?.trim() || mensajePorDefecto,
      undefined,
      cuerpo.datos?.idActividad,
    )
  } catch {
    return new ErrorActividad(mensajePorDefecto)
  }
}

const MENSAJE_SIN_CONEXION = 'No pudimos comunicarnos con Co3. Intenta de nuevo en un momento.'

async function leerMensajeError(respuesta: Response, mensajePorDefecto: string): Promise<string> {
  try {
    const cuerpo: unknown = await respuesta.json()
    if (cuerpo && typeof cuerpo === 'object' && 'mensaje' in cuerpo) {
      const { mensaje } = cuerpo as { mensaje: unknown }
      if (typeof mensaje === 'string' && mensaje.trim()) return mensaje
    }
  } catch {
    // el cuerpo no es JSON válido o está vacío; usamos el mensaje por defecto
  }
  return mensajePorDefecto
}

async function pedir(ruta: string, opciones: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(`${BASE_URL}${ruta}`, {
      // La sesión viaja como cookie httpOnly (docs/diseno-desarrollo-nucleo.md
      // §3.2), no como token en el cuerpo de la respuesta.
      credentials: 'include',
      ...opciones,
    })
  } catch {
    throw new ErrorActividad(MENSAJE_SIN_CONEXION)
  }
}

function enviar(
  ruta: string,
  datos: unknown,
  metodo: 'POST' | 'PUT' | 'PATCH' = 'POST',
): Promise<Response> {
  return pedir(ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  })
}

// GET /api/actividades (docs/diseno-desarrollo-nucleo.md §7.7): actividades
// donde el actor tiene membresía, con su rol en cada una.
export async function obtenerActividades(): Promise<Actividad[]> {
  const respuesta = await pedir('/api/actividades')

  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(respuesta, 'No pudimos cargar tus actividades.'),
    )
  }

  const { actividades } = (await respuesta.json()) as { actividades: Actividad[] }
  return actividades
}

// GET /api/actividades/{id} (docs/diseno-desarrollo-nucleo.md §7.7):
// actividad, configuración y capacidades del actor. 404 tanto si la
// actividad no existe como si el actor no es miembro (§3.3) — el mensaje
// del servidor ya no distingue los dos casos, así que tampoco lo hace este
// cliente.
export async function obtenerActividad(id: string): Promise<Actividad> {
  const respuesta = await pedir(`/api/actividades/${encodeURIComponent(id)}`)

  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(
        respuesta,
        'No encontramos esta actividad, o ya no formas parte de ella.',
      ),
    )
  }

  const { actividad } = (await respuesta.json()) as { actividad: Actividad }
  return actividad
}

// Campos de docs/diseno-desarrollo-general.md §5.1 (relación 'actividades').
// Al crear solo se pide la descripción (propuesta del 21 nov): las fechas,
// los días para reconocer y los equipos esperados nacen con valores por
// defecto y se ajustan en Planeación.
export interface DatosCrearActividad {
  nombre: string
  objetivo: string
  informacionGeneral: string
  // Autopercepción de quien organiza sobre cuánta libertad piensa ceder, a
  // lo más una opción. No configura ninguna función de seguimiento ni
  // existe en el diccionario de datos: es un campo de telemetría, pendiente
  // de confirmación de alcance en la reunión de equipo. El servidor lo
  // acepta si llega, pero no lo valida ni lo persiste. No debe
  // interpretarse como el modo de gestión de la actividad — esa idea se
  // descartó explícitamente en concepto-producto.md §1 a favor de
  // configurar cada función por separado.
  tipoActividadPercibida?: string
}

// POST /api/actividades (docs/diseno-desarrollo-nucleo.md §7.7): crea la
// actividad y la membresía de organizador. El servidor genera la clave de
// ingreso con un generador criptográficamente seguro (a diferencia de este
// cliente, que no genera nada).
export async function crearActividad(datos: DatosCrearActividad): Promise<Actividad> {
  const respuesta = await enviar('/api/actividades', datos)

  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(respuesta, 'No pudimos crear la actividad. Intenta de nuevo.'),
    )
  }

  const { actividad } = (await respuesta.json()) as { actividad: Actividad }
  return actividad
}

// PATCH /api/actividades/{id}: los equipos esperados o las fechas; solo los
// campos que cambian.
export interface CambiosActividad {
  numeroEquiposEsperado?: number
  fechaInicio?: string
  fechaTermino?: string
  fechaLimiteInscripcion?: string
  plazoCierreDias?: number
}

export interface ActividadEditada {
  actividad: Actividad
  /** Calendarios que no se recalcularon al mover las fechas (ajustados a
   * mano, o con algo que ya empezó). */
  calendariosSinRecalcular: string[]
}

export async function editarActividad(
  id: string,
  cambios: CambiosActividad,
): Promise<ActividadEditada> {
  const respuesta = await enviar(`/api/actividades/${encodeURIComponent(id)}`, cambios, 'PATCH')

  if (!respuesta.ok) {
    let detalle: Record<string, string> | undefined
    let mensaje = 'No pudimos guardar este cambio. Intenta de nuevo.'
    try {
      const cuerpo = (await respuesta.json()) as {
        mensaje?: string
        detallePorCampo?: Record<string, string>
      }
      detalle = cuerpo.detallePorCampo
      mensaje = Object.values(detalle ?? {})[0] ?? cuerpo.mensaje ?? mensaje
    } catch {
      // sin cuerpo JSON: el mensaje por defecto
    }
    throw new ErrorActividad(mensaje, detalle)
  }

  return (await respuesta.json()) as ActividadEditada
}

// GET /api/claves/{clave} (docs/diseno-desarrollo-nucleo.md §7.7): vista
// previa mínima, sin exigir membresía. Es la única ruta de la API que no
// cuelga de /actividades (§3.3), de ahí la ruta distinta.
export async function buscarActividadPorClave(clave: string): Promise<VistaPreviaActividad> {
  const respuesta = await pedir(`/api/claves/${encodeURIComponent(clave)}`)

  if (!respuesta.ok) {
    throw await errorDeClave(respuesta, 'Esta clave no corresponde a ninguna actividad.')
  }

  return (await respuesta.json()) as VistaPreviaActividad
}

// POST /api/claves/{clave}/union: se une como participante. Sin cuerpo: la
// clave va en la ruta y el actor lo resuelve la sesión.
export async function unirseConClave(clave: string): Promise<Actividad> {
  const respuesta = await pedir(`/api/claves/${encodeURIComponent(clave)}/union`, {
    method: 'POST',
  })

  if (!respuesta.ok) {
    throw await errorDeClave(respuesta, 'No pudimos unirte a esta actividad. Intenta de nuevo.')
  }

  const { actividad } = (await respuesta.json()) as { actividad: Actividad }
  return actividad
}

// POST /api/actividades/{id}/inscripcion/cierre (docs/diseno-desarrollo-nucleo.md
// §7.4 y §7.7): cierra la inscripción y pasa a formación de equipos. Es la
// acción de avance que PantallaResumenActividad muestra cuando
// 'cerrar_inscripcion' está en las capacidades del actor (§7.8, §4.3).
export async function cerrarInscripcion(id: string): Promise<Actividad> {
  const respuesta = await pedir(`/api/actividades/${encodeURIComponent(id)}/inscripcion/cierre`, {
    method: 'POST',
  })

  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(respuesta, 'No pudimos cerrar la inscripción. Intenta de nuevo.'),
    )
  }

  const { actividad } = (await respuesta.json()) as { actividad: Actividad }
  return actividad
}

// POST /api/actividades/{id}/cierre (docs/diseno-desarrollo-nucleo.md §7.4 y
// §7.7): inicia el periodo de cierre. Es la acción de avance que
// PantallaResumenActividad muestra cuando 'iniciar_cierre' está en las
// capacidades del actor (§7.8, §4.3).
export async function iniciarCierre(id: string): Promise<Actividad> {
  const respuesta = await pedir(`/api/actividades/${encodeURIComponent(id)}/cierre`, {
    method: 'POST',
  })

  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(respuesta, 'No pudimos iniciar el cierre. Intenta de nuevo.'),
    )
  }

  const { actividad } = (await respuesta.json()) as { actividad: Actividad }
  return actividad
}

// POST /api/actividades/{id}/archivo (docs/diseno-desarrollo-nucleo.md §7.4 y
// §7.7): archiva la actividad antes de que venza el plazo de cierre. La
// muestra PantallaConfirmarCierre cuando 'archivar' está en las capacidades.
export async function archivarActividad(id: string): Promise<Actividad> {
  const respuesta = await pedir(`/api/actividades/${encodeURIComponent(id)}/archivo`, {
    method: 'POST',
  })

  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(respuesta, 'No pudimos archivar la actividad. Intenta de nuevo.'),
    )
  }

  const { actividad } = (await respuesta.json()) as { actividad: Actividad }
  return actividad
}

// PUT /api/actividades/{id}/configuracion/{funcion} (docs/diseno-desarrollo-nucleo.md
// §7.7): fija el estado de una función. `cuerpo` es {estado} para las siete
// funciones simples, o {metas, avances, recursos} para espacio_equipo
// (validarDatosConfigurarFuncion en el servidor espera exactamente esa
// forma según la función).
export async function configurarFuncion(
  id: string,
  funcion: FuncionSeguimiento,
  cuerpo: Record<string, string>,
): Promise<Actividad> {
  const respuesta = await enviar(
    `/api/actividades/${encodeURIComponent(id)}/configuracion/${funcion}`,
    cuerpo,
    'PUT',
  )

  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(respuesta, 'No pudimos guardar este cambio. Intenta de nuevo.'),
    )
  }

  const { actividad } = (await respuesta.json()) as { actividad: Actividad }
  return actividad
}

// PUT /api/actividades/{id}/formacion/limites (nucleo §8.8, P-27): tamaño
// mínimo y máximo de un equipo. null quita el límite; lo que no se envía se
// conserva.
export interface LimitesEquipoCambios {
  minimo?: number | null
  maximo?: number | null
}

export async function fijarLimitesEquipo(
  id: string,
  cambios: LimitesEquipoCambios,
): Promise<Actividad> {
  const respuesta = await enviar(
    `/api/actividades/${encodeURIComponent(id)}/formacion/limites`,
    cambios,
    'PUT',
  )

  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(respuesta, 'No pudimos guardar el tamaño de los equipos.'),
    )
  }

  const { actividad } = (await respuesta.json()) as { actividad: Actividad }
  return actividad
}

// GET /api/actividades/{id}/periodos (docs/diseno-desarrollo-nucleo.md §9.4):
// calendario de avances, cancelados incluidos.
export async function obtenerPeriodos(id: string): Promise<PeriodoReporte[]> {
  const respuesta = await pedir(`/api/actividades/${encodeURIComponent(id)}/periodos`)

  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(respuesta, 'No pudimos cargar el calendario de entregas.'),
    )
  }

  const { periodos } = (await respuesta.json()) as { periodos: PeriodoReporte[] }
  return periodos
}

// GET /api/actividades/{id}/entregas-por-periodo: Operación de la
// planeación, cuánto se entregó en cada periodo activo de cada calendario.
export async function obtenerEntregasPorPeriodo(id: string): Promise<EntregasDePeriodo[]> {
  const respuesta = await pedir(`/api/actividades/${encodeURIComponent(id)}/entregas-por-periodo`)

  if (!respuesta.ok) {
    throw new ErrorActividad(await leerMensajeError(respuesta, 'No pudimos cargar lo entregado.'))
  }

  const { periodos } = (await respuesta.json()) as { periodos: EntregasDePeriodo[] }
  return periodos
}

// PUT /api/actividades/{id}/periodos: genera el calendario de un elemento a
// partir de una periodicidad y reemplaza el anterior, o lo borra con 'ninguna'.
export async function definirPeriodos(
  id: string,
  elemento: ElementoConCalendario,
  periodicidad: Periodicidad | 'ninguna',
): Promise<PeriodoReporte[]> {
  const respuesta = await enviar(
    `/api/actividades/${encodeURIComponent(id)}/periodos`,
    { elemento, periodicidad },
    'PUT',
  )

  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(respuesta, 'No pudimos guardar el calendario. Intenta de nuevo.'),
    )
  }

  const { periodos } = (await respuesta.json()) as { periodos: PeriodoReporte[] }
  return periodos
}

export interface CambiosPeriodo {
  fechaInicio?: string
  fechaFin?: string
  estado?: EstadoPeriodo
}

// PATCH /api/actividades/{id}/periodos/{idPeriodo}: mueve las fechas de un
// periodo o lo cancela/reactiva.
export async function actualizarPeriodo(
  id: string,
  idPeriodo: string,
  cambios: CambiosPeriodo,
): Promise<PeriodoReporte> {
  const respuesta = await enviar(
    `/api/actividades/${encodeURIComponent(id)}/periodos/${encodeURIComponent(idPeriodo)}`,
    cambios,
    'PATCH',
  )

  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(respuesta, 'No pudimos guardar este avance. Intenta de nuevo.'),
    )
  }

  const { periodo } = (await respuesta.json()) as { periodo: PeriodoReporte }
  return periodo
}

export interface Participante {
  idMembresia: string
  idUsuario: string
  nombre: string
  rol: 'organizador' | 'co-organizador' | 'participante'
  /** Instante real de unión (ISO completo), no una fecha de calendario. */
  fechaUnion: string
}

// GET /api/actividades/:id/participantes: miembros activos con rol
// participante. Lo consume el módulo de insignias para la vista de quien
// organiza; vive aquí porque las membresías son del núcleo.
export async function obtenerParticipantes(idActividad: string): Promise<Participante[]> {
  const respuesta = await pedir(`/api/actividades/${idActividad}/participantes`)
  if (!respuesta.ok) {
    throw new ErrorActividad(
      await leerMensajeError(respuesta, 'No pudimos cargar a los participantes.'),
    )
  }
  const cuerpo = (await respuesta.json()) as { participantes: Participante[] }
  return cuerpo.participantes
}
