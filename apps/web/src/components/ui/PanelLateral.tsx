import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import styles from './PanelLateral.module.css'

export interface PanelLateralProps {
  abierto: boolean
  titulo: string
  descripcion?: string
  onCerrar: () => void
  children: ReactNode
  /** 'amplio': para contenido con tablas (los ajustes de Planeación desde
   * Supervisión). */
  ancho?: 'normal' | 'amplio'
}

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Un panel abierto desde dentro de otro (Editar calendario dentro de Ajustar
// planeación) no se encima: se vuelve una vista del mismo panel, con un botón
// para regresar (revisión del 30 nov). El panel de afuera ofrece el lugar
// donde pintarla y recibe su título.
interface VistaInterna {
  titulo: string
  descripcion?: string
  volver: () => void
}

interface ContextoPanel {
  nodo: HTMLElement | null
  registrar: (vista: VistaInterna | null) => void
}

const ContextoPanelLateral = createContext<ContextoPanel | null>(null)

// Panel modal anclado a la derecha (DESIGN.md, "Side Panel"). Se pinta en un
// portal para que ningún ancestro con overflow lo recorte. Foco y teclado
// siguen el patrón de diálogo modal de WAI-ARIA: el foco entra al abrir y
// vuelve al disparador al cerrar, Esc cierra y Tab no sale del panel. Si ya
// está dentro de otro panel, se muestra como una vista de ese.
export function PanelLateral(props: PanelLateralProps) {
  const contenedor = useContext(ContextoPanelLateral)
  return contenedor ? (
    <VistaDentroDePanel {...props} contenedor={contenedor} />
  ) : (
    <PanelRaiz {...props} />
  )
}

function VistaDentroDePanel({
  abierto,
  titulo,
  descripcion,
  onCerrar,
  children,
  contenedor,
}: PanelLateralProps & { contenedor: ContextoPanel }) {
  const alCerrar = useRef(onCerrar)
  useLayoutEffect(() => {
    alCerrar.current = onCerrar
  })
  const { registrar, nodo } = contenedor

  useEffect(() => {
    if (!abierto) return
    registrar({ titulo, descripcion, volver: () => alCerrar.current() })
    return () => registrar(null)
  }, [abierto, titulo, descripcion, registrar])

  if (!abierto || !nodo) return null
  return createPortal(children, nodo)
}

function PanelRaiz({
  abierto,
  titulo,
  descripcion,
  onCerrar,
  children,
  ancho = 'normal',
}: PanelLateralProps) {
  const panel = useRef<HTMLDivElement>(null)
  const cuerpo = useRef<HTMLDivElement>(null)
  const botonVolver = useRef<HTMLButtonElement>(null)
  const idTitulo = useId()
  const [vista, setVista] = useState<VistaInterna | null>(null)
  const [nodoVista, setNodoVista] = useState<HTMLElement | null>(null)
  // Al entrar a una vista: dónde estaba el scroll y qué tenía el foco, para
  // regresar exactamente ahí.
  const antesDeLaVista = useRef<{ scroll: number; foco: HTMLElement | null } | null>(null)

  const registrar = useCallback((nueva: VistaInterna | null) => {
    if (nueva && !antesDeLaVista.current) {
      antesDeLaVista.current = {
        scroll: cuerpo.current?.scrollTop ?? 0,
        foco: document.activeElement as HTMLElement | null,
      }
    }
    setVista(nueva)
  }, [])
  const contexto = useMemo(() => ({ nodo: nodoVista, registrar }), [nodoVista, registrar])

  const hayVista = vista !== null
  useLayoutEffect(() => {
    if (!cuerpo.current) return
    if (hayVista) {
      cuerpo.current.scrollTop = 0
      botonVolver.current?.focus()
    } else if (antesDeLaVista.current) {
      cuerpo.current.scrollTop = antesDeLaVista.current.scroll
      antesDeLaVista.current.foco?.focus()
      antesDeLaVista.current = null
    }
  }, [hayVista])

  useEffect(() => {
    if (!abierto) return

    const disparador = document.activeElement as HTMLElement | null
    const overflowPrevio = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.focus()

    return () => {
      document.body.style.overflow = overflowPrevio
      disparador?.focus()
    }
  }, [abierto])

  if (!abierto) return null

  // Cerrar desde una vista cierra todo: también la vista, para que al volver
  // a abrir el panel empiece por su contenido principal.
  function cerrarTodo() {
    vista?.volver()
    antesDeLaVista.current = null
    onCerrar()
  }

  function manejarTeclado(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key === 'Escape') {
      evento.stopPropagation()
      // En una vista, Esc regresa; en el contenido principal, cierra.
      if (vista) vista.volver()
      else onCerrar()
      return
    }
    if (evento.key !== 'Tab' || !panel.current) return

    const enfocables = Array.from(panel.current.querySelectorAll<HTMLElement>(ENFOCABLES)).filter(
      // Sin lo que está oculto: el contenido principal mientras se ve una vista.
      (elemento) => !elemento.closest('[hidden]'),
    )
    if (enfocables.length === 0) {
      evento.preventDefault()
      return
    }
    const primero = enfocables[0]
    const ultimo = enfocables[enfocables.length - 1]
    if (
      evento.shiftKey &&
      (document.activeElement === primero || document.activeElement === panel.current)
    ) {
      evento.preventDefault()
      ultimo.focus()
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault()
      primero.focus()
    }
  }

  return createPortal(
    <div
      className={styles.fondo}
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) cerrarTodo()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        className={[styles.panel, ancho === 'amplio' ? styles.amplio : null]
          .filter(Boolean)
          .join(' ')}
        onKeyDown={manejarTeclado}
      >
        <div className={styles.encabezado}>
          <div className={styles.textos}>
            {vista ? (
              <button
                ref={botonVolver}
                type="button"
                className={styles.volver}
                onClick={() => vista.volver()}
              >
                <span aria-hidden="true">←</span> {titulo}
              </button>
            ) : null}
            <h2 id={idTitulo} className={styles.titulo}>
              {vista ? vista.titulo : titulo}
            </h2>
            {(vista ? vista.descripcion : descripcion) ? (
              <p className={styles.descripcion}>{vista ? vista.descripcion : descripcion}</p>
            ) : null}
          </div>
          <button
            type="button"
            className={styles.cerrar}
            onClick={cerrarTodo}
            aria-label="Cerrar"
            title="Cerrar"
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M5 5l10 10M15 5L5 15"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
        <div ref={cuerpo} className={styles.cuerpo}>
          {/* El contenido principal sigue montado mientras se ve una vista:
              conserva lo que se estaba editando y su lugar. */}
          <div hidden={hayVista}>
            <ContextoPanelLateral.Provider value={contexto}>
              {children}
            </ContextoPanelLateral.Provider>
          </div>
          <div ref={setNodoVista} hidden={!hayVista} />
        </div>
      </div>
    </div>,
    document.body,
  )
}
