import { Link } from 'react-router-dom'
import { Badge, Card } from '../../components/ui'
import { organiza } from './consultas'
import { infoFase } from './fase'
import type { Actividad } from './tipos'
import styles from './TarjetaActividad.module.css'

const PARTICIPANTES_FORMATO = new Intl.NumberFormat('es-MX')

export interface TarjetaActividadProps {
  actividad: Actividad
  /** 'fase': el estado real de la actividad. 'rol': organizo o participo,
   * para Archivadas, donde todas comparten estado. */
  etiqueta?: 'fase' | 'rol'
}

function EtiquetaTarjeta({ actividad, etiqueta }: Required<TarjetaActividadProps>) {
  if (etiqueta === 'rol') {
    return organiza(actividad) ? (
      <Badge variant="primary">Organizador</Badge>
    ) : (
      <Badge variant="success">Participante</Badge>
    )
  }
  const { etiqueta: texto, variant } = infoFase(actividad.fase)
  return <Badge variant={variant}>{texto}</Badge>
}

export function TarjetaActividad({ actividad, etiqueta = 'fase' }: TarjetaActividadProps) {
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
