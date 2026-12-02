import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { PestanaNav } from './PestanasNav'
import tabs from './Tabs.module.css'
import styles from './MenuNav.module.css'

export interface MenuNavProps {
  etiqueta: string
  items: PestanaNav[]
  /** 'pestana': dentro de una fila de pestañas. 'boton': suelto (las
   * secciones de un equipo que se revisa). */
  apariencia?: 'pestana' | 'boton'
}

function Chevron() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false" className={styles.chevron}>
      <path
        d="m5.5 8 4.5 4.5L14.5 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// Un botón que abre la lista de secciones de un grupo (Proyecto, Proceso
// colaborativo) y dice cuál está abierta: "Proyecto: Metas". Escape y clic
// fuera lo cierran.
export function MenuNav({ etiqueta, items, apariencia = 'boton' }: MenuNavProps) {
  const [abierto, setAbierto] = useState(false)
  const idMenu = useId()
  const contenedor = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const actual = items.find((item) => item.activo)

  useEffect(() => {
    if (!abierto) return
    function alPresionarTecla(evento: KeyboardEvent) {
      if (evento.key !== 'Escape') return
      setAbierto(false)
      boton.current?.focus()
    }
    function alHacerClic(evento: MouseEvent) {
      if (!contenedor.current?.contains(evento.target as Node)) setAbierto(false)
    }
    document.addEventListener('keydown', alPresionarTecla)
    document.addEventListener('mousedown', alHacerClic)
    return () => {
      document.removeEventListener('keydown', alPresionarTecla)
      document.removeEventListener('mousedown', alHacerClic)
    }
  }, [abierto])

  const claseBoton =
    apariencia === 'pestana'
      ? [tabs.tab, styles.pestana, actual ? tabs.activo : null]
      : [styles.boton, actual ? styles.botonActivo : null]

  return (
    <div ref={contenedor} className={styles.contenedor}>
      <button
        ref={boton}
        type="button"
        className={claseBoton.filter(Boolean).join(' ')}
        aria-expanded={abierto}
        aria-controls={idMenu}
        aria-current={actual ? 'page' : undefined}
        onClick={() => setAbierto(!abierto)}
      >
        {actual ? `${etiqueta}: ${actual.etiquetaActual ?? actual.etiqueta}` : etiqueta}
        <Chevron />
      </button>
      {abierto ? (
        <ul id={idMenu} className={styles.menu}>
          {items.map((item) => (
            <li key={item.clave}>
              {item.to ? (
                <Link
                  to={item.to}
                  className={[styles.opcion, item.activo ? styles.opcionActiva : null]
                    .filter(Boolean)
                    .join(' ')}
                  aria-current={item.activo ? 'page' : undefined}
                  onClick={() => setAbierto(false)}
                >
                  {item.etiqueta}
                </Link>
              ) : (
                <span className={[styles.opcion, styles.opcionDeshabilitada].join(' ')}>
                  {item.etiqueta}
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
