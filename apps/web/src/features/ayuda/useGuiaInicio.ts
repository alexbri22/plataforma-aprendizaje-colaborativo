import { useCallback, useSyncExternalStore } from 'react'
import { usePistas } from './usePistas'

const CLAVE_SESION = 'co3.guiaInicio.cerrada'

// La guía de inicio sale en cada sesión (reunión de noviembre) hasta que la
// persona marca "No volver a mostrar"; eso sí se guarda en el servidor
// (pista 'guia-inicio'). Cerrarla sin marcar solo la oculta en esta pestaña:
// cada pantalla monta su propio AppShell y no debe reaparecer con cada clic.
function leerCerrada(): boolean {
  try {
    return sessionStorage.getItem(CLAVE_SESION) === 'true'
  } catch {
    return false
  }
}

let cerrada = leerCerrada()
const oyentes = new Set<() => void>()

function suscribir(oyente: () => void) {
  oyentes.add(oyente)
  return () => oyentes.delete(oyente)
}

function fijarCerrada(valor: boolean) {
  cerrada = valor
  try {
    if (valor) sessionStorage.setItem(CLAVE_SESION, 'true')
    else sessionStorage.removeItem(CLAVE_SESION)
  } catch {
    // Sin almacenamiento, la guía vuelve a salir al recargar la página.
  }
  oyentes.forEach((oyente) => oyente())
}

/** Al cerrar sesión: la guía vuelve a salir en la siguiente. */
export function reiniciarGuiaDeSesion() {
  fijarCerrada(false)
}

export function useGuiaInicio() {
  const pistas = usePistas()
  const cerradaEnSesion = useSyncExternalStore(suscribir, () => cerrada)
  const { marcar } = pistas

  // Estable: Modal reinicia el foco cada vez que cambia onCerrar.
  const cerrar = useCallback(
    (noVolverAMostrar: boolean) => {
      fijarCerrada(true)
      if (noVolverAMostrar) marcar('guia-inicio')
    },
    [marcar],
  )

  return { visible: pistas.pendiente('guia-inicio') && !cerradaEnSesion, cerrar }
}
