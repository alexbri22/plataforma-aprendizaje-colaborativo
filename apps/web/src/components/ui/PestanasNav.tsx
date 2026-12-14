import { useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { MenuNav } from './MenuNav'
import tabs from './Tabs.module.css'
import styles from './PestanasNav.module.css'

export interface PestanaNav {
  clave: string
  etiqueta: string
  /** Sin destino: se ve, pero todavía no se puede abrir. */
  to?: string
  activo: boolean
  /** Cómo se nombra en el botón de un menú cuando es la abierta, si es más
   * específico que su etiqueta ("Bitácora de Ana Soto" en vez de
   * "Bitácoras"). */
  etiquetaActual?: string
  /** Un grupo con secciones (Proyecto, Proceso colaborativo): la pestaña
   * abre un menú con ellas y dice cuál está abierta. */
  menu?: PestanaNav[]
  /** Un pendiente: el punto lo acompaña y este texto lo explica a quien usa
   * lector de pantalla ("2 cursos nuevos sin ver"). */
  aviso?: string
}

export interface PestanasNavProps {
  label: string
  items: PestanaNav[]
  /** 'sm': una fila subordinada a otra (las secciones de un equipo). */
  tamano?: 'md' | 'sm'
}

// Pestañas que navegan entre pantallas (enlaces con aria-current), con el
// mismo aspecto que Tabs, que alterna paneles de una misma pantalla.
export function PestanasNav({ label, items, tamano = 'md' }: PestanasNavProps) {
  const lista = useRef<HTMLUListElement>(null)
  const claveActiva = items.find((item) => item.activo || item.menu?.some((m) => m.activo))?.clave

  // Cuando la fila se desplaza de lado (pantalla angosta), la pestaña abierta
  // queda a la vista aunque esté al final.
  // También al cambiar el ancho (girar la tableta, angostar la ventana): la
  // fila puede empezar a desplazarse sin que cambie la pestaña abierta.
  useLayoutEffect(() => {
    function mostrarActiva() {
      const ul = lista.current
      const activa = ul?.querySelector<HTMLElement>('[aria-current="page"]')
      if (!ul || !activa || ul.scrollWidth <= ul.clientWidth) return
      const caja = activa.getBoundingClientRect()
      const izquierda = caja.left - ul.getBoundingClientRect().left + ul.scrollLeft
      const derecha = izquierda + caja.width
      if (izquierda < ul.scrollLeft) ul.scrollLeft = izquierda
      else if (derecha > ul.scrollLeft + ul.clientWidth) ul.scrollLeft = derecha - ul.clientWidth
    }
    mostrarActiva()
    window.addEventListener('resize', mostrarActiva)
    return () => window.removeEventListener('resize', mostrarActiva)
  }, [claveActiva])

  return (
    <nav aria-label={label}>
      <ul
        ref={lista}
        className={[tabs.tablist, styles.lista, tamano === 'sm' ? styles.sm : null]
          .filter(Boolean)
          .join(' ')}
      >
        {items.map((item) => (
          <li key={item.clave}>
            {item.menu ? (
              <MenuNav etiqueta={item.etiqueta} items={item.menu} apariencia="pestana" />
            ) : item.to ? (
              <Link
                to={item.to}
                className={[tabs.tab, styles.pestana, item.activo ? tabs.activo : null]
                  .filter(Boolean)
                  .join(' ')}
                aria-current={item.activo ? 'page' : undefined}
              >
                {item.etiqueta}
                {item.aviso ? (
                  <>
                    <span className={styles.aviso} aria-hidden="true" />
                    <span className={styles.srOnly}>({item.aviso})</span>
                  </>
                ) : null}
              </Link>
            ) : (
              <span
                className={[tabs.tab, styles.pestana, styles.deshabilitada].join(' ')}
                aria-disabled="true"
              >
                {item.etiqueta}
              </span>
            )}
          </li>
        ))}
      </ul>
    </nav>
  )
}
