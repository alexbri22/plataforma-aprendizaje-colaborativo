import { useEffect, type RefObject } from 'react'

// Lo que marca un error en un formulario: un campo en rojo (Input, Textarea y
// Select ponen aria-invalid) o un aviso (AvisoError y los mensajes sueltos
// usan role="alert"). querySelector devuelve el primero en el orden del
// documento, que es el que la persona lee primero.
const SELECTOR_ERROR = '[aria-invalid="true"], [role="alert"]'
const SELECTOR_ENFOCABLE = 'input, select, textarea, button, a[href], [tabindex]'

function sinMovimiento(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Lleva la vista al primer error dentro de `contenedor` y, si es un campo, le
 * pone el foco. Sirve dentro de un popup, que tiene su propio desplazamiento:
 * sin esto, el campo se pone en rojo fuera de la vista y parece que el botón
 * no hizo nada. Devuelve false si no encontró ningún error.
 */
export function llevarAlPrimerError(contenedor: HTMLElement | null): boolean {
  const destino = contenedor?.querySelector<HTMLElement>(SELECTOR_ERROR)
  if (!destino) return false
  destino.scrollIntoView({ behavior: sinMovimiento() ? 'auto' : 'smooth', block: 'center' })
  if (destino.matches(SELECTOR_ENFOCABLE)) destino.focus({ preventScroll: true })
  return true
}

/**
 * Cada vez que `senal` cambia a un valor verdadero (un error nuevo de la
 * mutación, el objeto de errores de un intento fallido), lleva al primer
 * error dentro de `ref`. Corre después de pintar, cuando el campo ya está en
 * rojo.
 */
export function useLlevarAlPrimerError(ref: RefObject<HTMLElement | null>, senal: unknown) {
  useEffect(() => {
    if (senal) llevarAlPrimerError(ref.current)
  }, [ref, senal])
}
