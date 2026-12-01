import { Link } from 'react-router-dom'
import styles from './VolverAlInicio.module.css'

/** "← Volver al inicio" en las páginas públicas a las que se llega desde el
 * inicio (Características y Recursos sin sesión). Mismo estilo que "← Todos
 * los recursos" en la ficha de un recurso. */
export function VolverAlInicio() {
  return (
    <Link to="/" className={styles.volver}>
      ← Volver al inicio
    </Link>
  )
}
