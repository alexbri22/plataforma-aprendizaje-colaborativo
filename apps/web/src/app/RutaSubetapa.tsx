import type { ReactNode } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { IconoCargando } from '../components/ui'
import {
  PantallaConfiguracion,
  PantallaConfirmarCierre,
  PantallaInscripcion,
  PantallaOperacion,
  PantallaResumenActividad,
  etapaActual,
  leerUltimaSubetapa,
  organizaActividad,
  resolverSubetapa,
  useActividad,
  type EtapaActividad,
  type Subetapa,
} from '../features/actividades'
import { PantallaEquipos } from '../features/equipos'
import { PantallaCalificaciones } from '../features/evaluacion/PantallaCalificaciones'
import { PantallaMisResultados } from '../features/evaluacion/PantallaMisResultados'
import { PantallaReconocer, useRitual } from '../features/insignias'
import { PantallaPublicacion, PantallaRetroalimentacion } from '../features/seguimiento'
import styles from './RutaSubetapa.module.css'

type Pantallas = Partial<Record<`${EtapaActividad}/${Subetapa}`, ReactNode>>

// Lo que comparten ambos roles; cada pantalla ajusta lo que muestra según
// las capacidades de quien la ve.
const COMUNES: Pantallas = {
  'creacion/descripcion': <PantallaResumenActividad />,
  'creacion/equipos': <PantallaEquipos vista="conformacion" />,
  'supervision/planeacion': <PantallaOperacion />,
  'supervision/equipos': <PantallaEquipos vista="equipos" />,
  'supervision/evaluacion': <PantallaRetroalimentacion />,
  'cierre/reconocimientos': <PantallaReconocer />,
  'cierre/publicacion': <PantallaPublicacion />,
}

const ORGANIZA: Pantallas = {
  ...COMUNES,
  'creacion/planeacion': <PantallaConfiguracion />,
  'creacion/inscripcion': <PantallaInscripcion />,
  'cierre/confirmar': <PantallaConfirmarCierre />,
  'cierre/calificaciones': <PantallaCalificaciones />,
}

const PARTICIPA: Pantallas = {
  ...COMUNES,
  'cierre/calificaciones': <PantallaMisResultados />,
}

// /actividades/:id y /actividades/:id/:etapa/:subetapa (reunión de
// noviembre): solo se abre la etapa en curso; cualquier otra lleva a ella
// (features/actividades/etapas.ts).
export function RutaSubetapa() {
  const {
    id = '',
    etapa,
    subetapa,
  } = useParams<{
    id: string
    etapa: string
    subetapa: string
  }>()
  const actividadQuery = useActividad(id)
  const actividad = actividadQuery.data
  const enCierre = actividad ? etapaActual(actividad) === 'cierre' : false
  const ritualQuery = useRitual(id, { enabled: enCierre })

  if (actividadQuery.isPending || (enCierre && ritualQuery.isPending)) {
    return (
      <AppShell
        seccionActiva="actividades"
        titulo="Actividad"
        contexto={{ idActividad: id, seccion: 'resumen' }}
      >
        <div className={styles.cargando} role="status" aria-label="Cargando la actividad">
          <IconoCargando size={24} />
        </div>
      </AppShell>
    )
  }

  if (actividadQuery.isError || !actividad) {
    return (
      <AppShell seccionActiva="actividades" titulo="Actividad no encontrada">
        <p className={styles.texto}>No encontramos esta actividad, o ya no formas parte de ella.</p>
      </AppShell>
    )
  }

  // Abrir la actividad lleva a la última pestaña que se vio en su etapa.
  const ultima = leerUltimaSubetapa(id)
  const resolucion = resolverSubetapa(actividad, etapa, subetapa, {
    ritualAbierto: Boolean(ritualQuery.data?.contexto.abierto),
    preferida: ultima?.etapa === etapaActual(actividad) ? ultima.subetapa : undefined,
  })
  if (resolucion.tipo === 'redirigir') return <Navigate to={resolucion.to} replace />

  const pantallas = organizaActividad(actividad) ? ORGANIZA : PARTICIPA
  const pantalla = pantallas[`${resolucion.etapa}/${resolucion.subetapa}`]
  return pantalla ?? <Navigate to={`/actividades/${id}`} replace />
}
