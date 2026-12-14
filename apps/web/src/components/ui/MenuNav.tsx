import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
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

// Margen entre el menú y el borde de la ventana, y entre el menú y su botón.
const MARGEN_VENTANA = 8
const SEPARACION = 4

// Un botón que abre la lista de secciones de un grupo (Proyecto, Proceso
// colaborativo) y dice cuál está abierta: "Proyecto: Metas". Escape y clic
// fuera lo cierran. La lista va en posición fija, medida desde el botón: en
// una pantalla angosta las pestañas se desplazan de lado y ese contenedor
// recortaría una lista que cuelga de él.
export function MenuNav({ etiqueta, items, apariencia = 'boton' }: MenuNavProps) {
  const [abierto, setAbierto] = useState(false)
  const idMenu = useId()
  const contenedor = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLUListElement>(null)
  const [posicion, setPosicion] = useState<{
    top: number
    left: number
    minWidth: number
    maxHeight: number
  }>()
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

  // Antes de pintarse, y otra vez si la página o las pestañas se desplazan o
  // cambia el tamaño de la ventana. Nunca se sale por la derecha; si abajo no
  // cabe y arriba hay más lugar, abre hacia arriba; y nunca es más alta que
  // el espacio que tiene (se desplaza por dentro): una lista fija no alarga
  // la página, así que lo que quedara fuera de la ventana no se alcanzaría.
  useLayoutEffect(() => {
    if (!abierto) return
    function ubicar() {
      const caja = boton.current?.getBoundingClientRect()
      if (!caja) return
      const ancho = menu.current?.offsetWidth ?? 0
      const alto = menu.current?.scrollHeight ?? 0
      const maximo = window.innerWidth - ancho - MARGEN_VENTANA
      const abajo = window.innerHeight - caja.bottom - SEPARACION - MARGEN_VENTANA
      const arriba = caja.top - SEPARACION - MARGEN_VENTANA
      const haciaArriba = alto > abajo && arriba > abajo
      const espacio = haciaArriba ? arriba : abajo
      setPosicion({
        top: haciaArriba
          ? caja.top - SEPARACION - Math.min(alto, espacio)
          : caja.bottom + SEPARACION,
        left: Math.max(MARGEN_VENTANA, Math.min(caja.left, maximo)),
        minWidth: caja.width,
        maxHeight: espacio,
      })
    }
    ubicar()
    window.addEventListener('scroll', ubicar, true)
    window.addEventListener('resize', ubicar)
    return () => {
      window.removeEventListener('scroll', ubicar, true)
      window.removeEventListener('resize', ubicar)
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
        <span className={styles.texto}>
          {actual ? `${etiqueta}: ${actual.etiquetaActual ?? actual.etiqueta}` : etiqueta}
        </span>
        <Chevron />
      </button>
      {abierto ? (
        <ul ref={menu} id={idMenu} className={styles.menu} style={posicion}>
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
