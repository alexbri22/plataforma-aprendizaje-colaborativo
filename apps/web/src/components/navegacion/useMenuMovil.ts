import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'

// En pantallas angostas la barra lateral no cabe junto al contenido: se
// esconde tras un botón "Menú" y se abre como un panel sobre la pantalla. Este
// es su estado y su comportamiento de diálogo: Escape y el fondo la cierran,
// el foco entra al abrirla y vuelve al botón al cerrarla, Tab no se sale de
// ella y la página de atrás no se desplaza. Elegir un destino también la
// cierra (la pantalla nueva puede reutilizar el mismo AppShell).
//
// Debe coincidir con el @media de AppShell.module.css.
export const CONSULTA_MENU_MOVIL = '(max-width: 860px)'

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function useMenuMovil() {
  const [abierto, setAbierto] = useState(false)
  const refBoton = useRef<HTMLButtonElement>(null)
  const refPanel = useRef<HTMLElement>(null)
  const refCerrar = useRef<HTMLButtonElement>(null)

  const cerrar = useCallback((devolverFoco = true) => {
    setAbierto(false)
    if (devolverFoco) refBoton.current?.focus()
  }, [])

  useEffect(() => {
    if (!abierto) return
    refCerrar.current?.focus()

    function alPresionarTecla(evento: KeyboardEvent) {
      if (evento.key === 'Escape') {
        cerrar()
        return
      }
      if (evento.key !== 'Tab' || !refPanel.current) return
      const enfocables = [...refPanel.current.querySelectorAll<HTMLElement>(ENFOCABLES)].filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      )
      if (enfocables.length === 0) return
      const primero = enfocables[0]
      const ultimo = enfocables[enfocables.length - 1]
      if (evento.shiftKey && document.activeElement === primero) {
        evento.preventDefault()
        ultimo.focus()
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault()
        primero.focus()
      }
    }

    // Si la ventana se ensancha con el panel abierto, vuelve la barra fija.
    const consulta = window.matchMedia?.(CONSULTA_MENU_MOVIL)
    function alCambiarAncho() {
      if (!consulta?.matches) setAbierto(false)
    }

    // Sin scroll, el carril que reserva `scrollbar-gutter: stable` (index.css)
    // quedaría como una franja en blanco fuera del fondo oscuro: se libera.
    const raiz = document.documentElement
    const desbordeAnterior = document.body.style.overflow
    const carrilAnterior = raiz.style.scrollbarGutter
    document.body.style.overflow = 'hidden'
    raiz.style.scrollbarGutter = 'auto'
    document.addEventListener('keydown', alPresionarTecla)
    consulta?.addEventListener?.('change', alCambiarAncho)
    return () => {
      document.body.style.overflow = desbordeAnterior
      raiz.style.scrollbarGutter = carrilAnterior
      document.removeEventListener('keydown', alPresionarTecla)
      consulta?.removeEventListener?.('change', alCambiarAncho)
    }
  }, [abierto, cerrar])

  // Un clic en cualquier enlace del panel lleva a otra pantalla: se cierra.
  const alHacerClicEnPanel = useCallback(
    (evento: MouseEvent<HTMLElement>) => {
      if (abierto && (evento.target as Element).closest('a[href]')) cerrar(false)
    },
    [abierto, cerrar],
  )

  return {
    abierto,
    abrir: () => setAbierto(true),
    cerrar,
    alHacerClicEnPanel,
    refBoton,
    refPanel,
    refCerrar,
  }
}
