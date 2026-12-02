import { useSearchParams } from 'react-router-dom'
import { useSesion } from '../cuentas'
// Directo del hook: el índice de Actividades exporta pantallas que montan el
// marco de Formación.
import { useActividad } from '../actividades/useActividades'
import { useFormacionDeActividad } from './useFormacionActividad'

/*
 * El curso abierto desde la formación de una actividad (INT-01). Los enlaces
 * de esa pantalla llevan ?actividad=<id>; la ficha del curso y sus lecciones
 * lo conservan para ofrecer el regreso y decir que el curso se pidió ahí. En
 * la dirección, y no en el estado de la navegación, para que sobreviva a
 * recargar y se pueda compartir. Quien no es miembro de esa actividad, o abre
 * el curso sin venir de ella, ve el curso como siempre.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function useOrigenActividad(): { idActividad: string | null; sufijo: string } {
  const [parametros] = useSearchParams()
  const id = parametros.get('actividad') ?? ''
  return UUID.test(id)
    ? { idActividad: id, sufijo: `?actividad=${id}` }
    : { idActividad: null, sufijo: '' }
}

/** El nombre de la actividad de origen y cómo se pidió ahí este curso. Null
 * mientras no se sepa, sin sesión o si la persona no es miembro. */
export function useCursoEnActividad(idActividad: string | null, idCurso: string) {
  const { usuario } = useSesion()
  const habilitado = idActividad !== null && usuario !== null
  const actividad = useActividad(idActividad ?? '', { enabled: habilitado })
  const formacion = useFormacionDeActividad(idActividad ?? '', { enabled: habilitado })
  if (!habilitado || !actividad.data) return null
  const asignacion = formacion.data?.asignaciones.find((a) => a.curso.idCurso === idCurso)
  return {
    idActividad: idActividad as string,
    nombre: actividad.data.nombre,
    requerido: asignacion ? asignacion.requerido : null,
  }
}
