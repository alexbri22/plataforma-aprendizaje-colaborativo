import type { Actividad } from './tipos'

// Las consultas de "Actividades" en la barra lateral (reunión de noviembre):
// las que organizo se reparten por etapa (creación, supervisión, cierre), las
// que participo van juntas sin importar la etapa, y las archivadas de ambos
// roles van aparte. 'todas' es lo que se ve al pulsar "Actividades".
export type ConsultaActividades =
  'todas' | 'creacion' | 'supervision' | 'cierre' | 'participacion' | 'archivadas'

export interface InfoConsulta {
  titulo: string
  ruta: string
}

export const INFO_CONSULTA: Record<ConsultaActividades, InfoConsulta> = {
  todas: { titulo: 'Actividades', ruta: '/actividades' },
  creacion: { titulo: 'En creación', ruta: '/actividades/en-creacion' },
  supervision: { titulo: 'En supervisión', ruta: '/actividades/en-supervision' },
  cierre: { titulo: 'En cierre', ruta: '/actividades/en-cierre' },
  participacion: { titulo: 'En participación', ruta: '/actividades/en-participacion' },
  archivadas: { titulo: 'Archivadas', ruta: '/actividades/archivadas' },
}

// Orden de la barra lateral; 'todas' no es una entrada, es el propio grupo.
export const ORDEN_CONSULTAS: Exclude<ConsultaActividades, 'todas'>[] = [
  'creacion',
  'supervision',
  'cierre',
  'participacion',
  'archivadas',
]

export function organiza(actividad: Pick<Actividad, 'rol'>): boolean {
  return actividad.rol !== 'participante'
}

/** A qué consulta pertenece una actividad (sin contar 'todas'). Quien
 * co-organiza la ve igual que quien organiza. */
export function consultaDeActividad(
  actividad: Pick<Actividad, 'rol' | 'fase'>,
): Exclude<ConsultaActividades, 'todas'> {
  if (actividad.fase === 'archivada') return 'archivadas'
  if (!organiza(actividad)) return 'participacion'
  if (actividad.fase === 'desarrollo') return 'supervision'
  if (actividad.fase === 'cierre') return 'cierre'
  // configuracion, inscripcion y formacion_equipos
  return 'creacion'
}

export function filtrarPorConsulta<T extends Pick<Actividad, 'rol' | 'fase'>>(
  actividades: T[],
  consulta: ConsultaActividades,
): T[] {
  if (consulta === 'todas') return actividades
  return actividades.filter((actividad) => consultaDeActividad(actividad) === consulta)
}
