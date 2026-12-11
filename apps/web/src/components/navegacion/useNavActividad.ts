import { useActividad } from '../../features/actividades'
import { leerEquipoSupervisado } from '../../features/actividades/ultimaSubetapa'
import { useEquipo, useEquipos } from '../../features/equipos/useEquipos'
import { useRitual } from '../../features/insignias'
// Directo del hook, no del índice de Formación: el índice exporta pantallas
// que montan AppShell, y eso cerraría un ciclo de importaciones.
import {
  cursosSinVer,
  useFormacionDeActividad,
} from '../../features/formacion/useFormacionActividad'
import { construirNavActividad, type ContextoNav, type NavActividad } from './construirNavActividad'

export interface EstadoNavActividad {
  /** Mientras no se sabe a qué rama cuelga la actividad. */
  cargando: boolean
  nav: NavActividad | null
  idActividad: string | null
  idEquipo: string | null
  idMiMembresia?: string
}

// Junta lo que el encabezado de la actividad necesita con las mismas claves de
// query que ya usan las pantallas (actividad, equipo, ritual): al navegar
// entre secciones todo sale de la caché y el encabezado no parpadea.
export function useNavActividad(contexto: ContextoNav | undefined): EstadoNavActividad {
  const idEquipoContexto = contexto && 'idEquipo' in contexto ? contexto.idEquipo : ''
  const idActividadContexto = contexto && 'idActividad' in contexto ? contexto.idActividad : ''

  // Desde un equipo, la actividad sale del equipo.
  const equipoContexto = useEquipo(idEquipoContexto, { enabled: Boolean(idEquipoContexto) })
  const idActividad = idActividadContexto || equipoContexto.data?.idActividad || ''
  const actividadQuery = useActividad(idActividad, { enabled: Boolean(idActividad) })
  const actividad = actividadQuery.data

  // El equipo propio de quien participa, para nombrarlo en el encabezado,
  // salvo que sea el mismo que se está viendo.
  const idMiEquipo = actividad?.idMiEquipo ?? ''
  const necesitaMiEquipo = Boolean(idMiEquipo) && idMiEquipo !== idEquipoContexto
  const miEquipoQuery = useEquipo(idMiEquipo, { enabled: necesitaMiEquipo })

  const ritualQuery = useRitual(idActividad, { enabled: Boolean(idActividad) })

  // Quien organiza revisa un equipo a la vez en Proyecto y Proceso: los
  // menús llevan al que ve, al último que revisó o al primero, y el
  // selector cambia de uno a otro. Desde el desarrollo ya no cambian.
  const organiza = Boolean(actividad) && actividad?.rol !== 'participante'
  const conEquipos =
    organiza &&
    (actividad?.fase === 'desarrollo' ||
      actividad?.fase === 'cierre' ||
      actividad?.fase === 'archivada')
  const equiposQuery = useEquipos(idActividad, { enabled: Boolean(idActividad) && conEquipos })
  const equipos = conEquipos ? (equiposQuery.data?.equipos ?? []) : []
  const recordado = idActividad ? leerEquipoSupervisado(idActividad) : null
  const idEquipoSupervisado =
    idEquipoContexto || equipos.find((e) => e.id === recordado)?.id || equipos[0]?.id || null

  // Formación (INT-01): solo quien participa lleva aviso, de cursos que le
  // asignaron y no ha visto; se apaga al entrar a Formación. Es la misma query que la pantalla de Formación: al entrar
  // ahí sale de la caché.
  const participa = actividad?.rol === 'participante'
  const formacionQuery = useFormacionDeActividad(idActividad, { enabled: participa })

  if (!contexto) {
    return { cargando: false, nav: null, idActividad: null, idEquipo: null }
  }

  const equipo = idEquipoContexto ? equipoContexto.data : undefined
  const nav = actividad
    ? construirNavActividad({
        actividad,
        equipo,
        miEquipo: !idMiEquipo ? undefined : necesitaMiEquipo ? miEquipoQuery.data : equipo,
        equipos,
        idEquipoSupervisado,
        ritual: ritualQuery.data?.contexto,
        contexto,
        cursosNuevos: participa ? cursosSinVer(formacionQuery.data) : 0,
      })
    : null

  return {
    // Un query deshabilitado también queda "pending": solo un error corta la espera.
    cargando: !actividad && !actividadQuery.isError && !equipoContexto.isError,
    nav,
    idActividad: idActividad || null,
    idEquipo: idEquipoContexto || null,
    idMiMembresia: actividad?.idMiMembresia,
  }
}
