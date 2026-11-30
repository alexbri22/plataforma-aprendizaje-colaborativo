import { Link } from 'react-router-dom'
import styles from './IndicadorEtapas.module.css'

export interface PasoEtapa {
  clave: string
  etiqueta: string
  /** Dónde ya se terminó, dónde se está y lo que falta. */
  estado: 'completada' | 'actual' | 'futura'
  /** Sin destino: no se puede abrir (una etapa que todavía no llega). */
  to?: string
  /** La etapa que se está viendo (la actual, o una pasada a la que se
   * regresó para consultarla). */
  vista: boolean
}

export interface IndicadorEtapasProps {
  label: string
  pasos: PasoEtapa[]
}

function Marca({ estado }: { estado: PasoEtapa['estado'] }) {
  // La bolita va sobre un tramo de línea a cada lado, que se une con el
  // conector hacia el paso vecino.
  return (
    <span className={[styles.pista, styles[estado]].join(' ')} aria-hidden="true">
      <span className={styles.marca} />
    </span>
  )
}

const TEXTO_ESTADO: Record<PasoEtapa['estado'], string> = {
  completada: 'terminada',
  actual: 'en curso',
  futura: 'todavía no empieza',
}

// Etapas secuenciales (las de quien participa): una línea con lo terminado,
// lo actual y lo que falta. Las terminadas se abren para consultarlas.
export function IndicadorEtapas({ label, pasos }: IndicadorEtapasProps) {
  return (
    <nav aria-label={label}>
      <ol className={styles.lista}>
        {pasos.map((paso) => {
          const contenido = (
            <>
              <Marca estado={paso.estado} />
              <span className={styles.etiqueta}>{paso.etiqueta}</span>
              <span className={styles.oculto}>, {TEXTO_ESTADO[paso.estado]}</span>
            </>
          )
          const clases = [styles.paso, paso.vista ? styles.vista : null].filter(Boolean).join(' ')
          return (
            <li key={paso.clave} className={styles.item}>
              {paso.to ? (
                <Link
                  to={paso.to}
                  className={clases}
                  aria-current={paso.vista ? 'step' : undefined}
                >
                  {contenido}
                </Link>
              ) : (
                <span className={[clases, styles.deshabilitado].join(' ')} aria-disabled="true">
                  {contenido}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
