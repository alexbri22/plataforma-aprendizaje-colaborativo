import { Link } from 'react-router-dom'
import { Badge, Card } from '../../components/ui'
import { organiza } from './consultas'
import { etiquetaDeTarjeta } from './etapas'
import { infoFase } from './fase'
import { leerUltimaSubetapa } from './ultimaSubetapa'
import type { Actividad } from './tipos'
import styles from './TarjetaActividad.module.css'

const PARTICIPANTES_FORMATO = new Intl.NumberFormat('es-MX')

export interface TarjetaActividadProps {
  actividad: Actividad
  /** 'subetapa': la subetapa en que va (quien organiza) o la etapa (quien
   * participa). 'etapaYSubetapa': además la etapa, para la vista general de
   * Actividades. 'rol': organizo o participo, para Archivadas, donde todas
   * comparten estado. */
  etiqueta?: 'subetapa' | 'etapaYSubetapa' | 'rol'
}

// Cada subetapa de una etapa con su color, como en la propuesta. Sin
// 'accent': Apothecary Amber queda para insignias y archivado.
const COLOR_POR_INDICE = ['primary', 'success', 'warning', 'neutral'] as const

function EtiquetaTarjeta({ actividad, etiqueta }: Required<TarjetaActividadProps>) {
  if (etiqueta === 'rol') {
    return organiza(actividad) ? (
      <Badge variant="primary">Organizador</Badge>
    ) : (
      <Badge variant="success">Participante</Badge>
    )
  }
  const subetapa = etiquetaDeTarjeta(
    actividad,
    leerUltimaSubetapa(actividad.id),
    etiqueta === 'etapaYSubetapa',
  )
  if (!subetapa) {
    const { etiqueta: texto, variant } = infoFase(actividad.fase)
    return <Badge variant={variant}>{texto}</Badge>
  }
  return <Badge variant={COLOR_POR_INDICE[subetapa.indice] ?? 'neutral'}>{subetapa.texto}</Badge>
}

export function TarjetaActividad({ actividad, etiqueta = 'subetapa' }: TarjetaActividadProps) {
  return (
    <Link to={`/actividades/${actividad.id}`} className={styles.enlace}>
      <Card className={styles.tarjeta}>
        <div className={styles.cabecera}>
          <h3 className={styles.nombre}>{actividad.nombre}</h3>
          <EtiquetaTarjeta actividad={actividad} etiqueta={etiqueta} />
        </div>
        {/* Rotulado, como el pie ("Clave: …"): sin la etiqueta no se
            entendía qué era este texto. */}
        <p className={styles.objetivo}>
          <span className={styles.etiqueta}>Objetivo:</span> {actividad.objetivo}
        </p>

        <div className={styles.pie}>
          {actividad.rol === 'co-organizador' ? (
            <span className={styles.rol}>Co-organizas</span>
          ) : null}
          <span className={styles.meta}>
            {PARTICIPANTES_FORMATO.format(actividad.numParticipantes)} participantes
          </span>
          <span className={styles.meta}>{actividad.fechaClave}</span>
        </div>
      </Card>
    </Link>
  )
}
