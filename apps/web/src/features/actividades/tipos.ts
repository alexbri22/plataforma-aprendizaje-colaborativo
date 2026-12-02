import type { AccionActividad, FuncionSeguimiento } from '@plataforma/shared'

// Las seis fases del ciclo de vida (docs/diseno-desarrollo-nucleo.md §7.4).
export type FaseActividad =
  'configuracion' | 'inscripcion' | 'formacion_equipos' | 'desarrollo' | 'cierre' | 'archivada'

export type RolActividad = 'organizador' | 'co-organizador' | 'participante'

export interface Actividad {
  id: string
  nombre: string
  objetivo: string
  fase: FaseActividad
  rol: RolActividad
  numParticipantes: number
  /** Texto breve orientado a acción, ej. "Semana 3 de 6" o "Inscripción cierra el 2 de septiembre". */
  fechaClave: string
  /** Solo existe desde que se abre la inscripción (docs/diseno-desarrollo-nucleo.md §7.2). */
  claveIngreso?: string
  // Nombre completo de quien organiza (docs/diseno-desarrollo-general.md §4.6).
  // El buscador de Actividades lo usa junto con nombre y clave.
  nombreOrganizador: string
  // Campos de docs/diseno-desarrollo-general.md §5.1 (relación 'actividades').
  // Opcionales en el tipo porque las fixtures anteriores a esta decisión no
  // los tienen todos; el formulario de creación sí los exige.
  informacionGeneral?: string
  fechaInicio?: string
  fechaTermino?: string
  fechaLimiteInscripcion?: string
  plazoCierreDias?: number
  numeroEquiposEsperado?: number
  // Ajuste de la formación de equipos (nucleo §8.8, P-27); nulo = sin límite.
  tamanoMinimoEquipo?: number | null
  tamanoMaximoEquipo?: number | null
  // Solo GET /api/actividades/{id} los incluye, no el listado (docs/diseno-desarrollo-nucleo.md
  // §4.3 y §4.2): el conjunto de acciones que el actor puede ejecutar ahora
  // mismo. La pantalla nunca vuelve a evaluar rol ni fase por su cuenta,
  // solo consulta este arreglo.
  capacidades?: AccionActividad[]
  /** Durante el desarrollo y el cierre, para quien puede ajustar funciones:
   * las opciones que ya no se pueden elegir y por qué. Clave: la función, o
   * "espacio_equipo:<elemento>". */
  opcionesBloqueadas?: Record<string, { opciones: string[] | 'todas'; motivo: string }>
  configuracion?: Partial<Record<FuncionSeguimiento, string>>
  // Solo GET /api/actividades/{id} (como capacidades y configuracion): la
  // propia membresía del actor, para saber si una fila con autoría (una
  // entrada de bitácora, un comentario) es suya.
  idMiMembresia?: string
  // Solo GET /api/actividades/{id}: el equipo del actor en esta actividad, o
  // null si todavía no integra ninguno. Con él se entra directo al espacio
  // del propio equipo sin pasar por la lista de equipos.
  idMiEquipo?: string | null
}

// Lo mínimo que devuelve GET /api/claves/{clave} para decidir si unirse
// (docs/diseno-desarrollo-nucleo.md §3.3): nada que permita distinguir esta
// actividad de otra ajena más allá de lo necesario para esa decisión.
export interface VistaPreviaActividad {
  nombre: string
  objetivo: string
  nombreOrganizador: string
}
