import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import type { ContextoNav } from '../components/navegacion/construirNavActividad'
import { AvisoError, Card, IconoCargando } from '../components/ui'
import {
  leerEquipoSupervisado,
  rutaProceso,
  rutaProyecto,
  useActividad,
} from '../features/actividades'
import { useEquipos } from '../features/equipos/useEquipos'
import styles from './RutaSubetapa.module.css'

const TITULO = { proyecto: 'Proyecto', proceso: 'Proceso colaborativo' } as const

// Supervisión › Proyecto o Proceso colaborativo, para quien organiza: lleva
// al último equipo que revisó (o al primero), donde un selector cambia de
// equipo. `?seccion=` abre una sección concreta (la agenda de Operación lo
// usa para llevar a los avances o a las bitácoras).
export function IrAEquipoSupervisado({ subetapa }: { subetapa: 'proyecto' | 'proceso' }) {
  const { id = '' } = useParams<{ id: string }>()
  const [parametros] = useSearchParams()
  const actividadQuery = useActividad(id)
  const equiposQuery = useEquipos(id)
  const contexto: ContextoNav = {
    idActividad: id,
    seccion: 'resumen',
    pestana: ['supervision', subetapa],
  }

  if (actividadQuery.isPending || equiposQuery.isPending) {
    return (
      <AppShell seccionActiva="actividades" titulo={TITULO[subetapa]} contexto={contexto}>
        <div className={styles.cargando} role="status" aria-label="Cargando los equipos">
          <IconoCargando size={24} />
        </div>
      </AppShell>
    )
  }
  if (actividadQuery.isError || equiposQuery.isError) {
    return (
      <AppShell seccionActiva="actividades" titulo={TITULO[subetapa]} contexto={contexto}>
        <AvisoError mensaje="No pudimos cargar los equipos." />
      </AppShell>
    )
  }

  const { equipos } = equiposQuery.data
  const recordado = leerEquipoSupervisado(id)
  const equipo = equipos.find((e) => e.id === recordado) ?? equipos[0]
  if (!equipo) {
    return (
      <AppShell seccionActiva="actividades" titulo={TITULO[subetapa]} contexto={contexto}>
        <Card>
          <p className={styles.aviso}>Todavía no hay equipos.</p>
        </Card>
      </AppShell>
    )
  }

  const seccion = parametros.get('seccion')
  const destino = seccion
    ? `/equipos/${equipo.id}/${seccion}`
    : subetapa === 'proyecto'
      ? rutaProyecto(actividadQuery.data, equipo.id)
      : rutaProceso(actividadQuery.data, equipo.id)
  return <Navigate to={destino ?? `/actividades/${id}`} replace />
}
