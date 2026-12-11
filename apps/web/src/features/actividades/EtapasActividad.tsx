import { Card } from '../../components/ui'
import { guiaEtapa } from './guiaEtapa'
import type { Actividad } from './tipos'
import styles from './EtapasActividad.module.css'

// Qué se hace en la etapa actual según el rol (guiaEtapa). Informativo, sin
// botones ni enlaces (decisión de producto): cada paso nombra la sección de
// la barra lateral donde se hace, para que la persona aprenda a moverse por
// la plataforma. En qué etapa va la actividad lo dice solo la barra lateral:
// una línea de etapas aquí, estática, confundía junto a la de la barra.
export function EtapasActividad({ actividad }: { actividad: Actividad }) {
  const guia = guiaEtapa(actividad)

  return (
    <Card className={styles.tarjeta}>
      {guia ? (
        <div className={styles.guia}>
          <h2 className={styles.titulo}>En este momento de la actividad</h2>
          <ul className={styles.pasos}>
            {[guia.principal, ...guia.tambien].map((paso, indice) => (
              <li key={paso.texto} className={indice === 0 ? styles.pasoPrincipal : styles.paso}>
                {paso.donde ? <span className={styles.donde}>{paso.donde}</span> : null}
                <span>{paso.texto}</span>
              </li>
            ))}
          </ul>
          {guia.nota ? <p className={styles.texto}>{guia.nota}</p> : null}
        </div>
      ) : null}
    </Card>
  )
}
