import { alCambiarDeIdentidad } from '../cuentas'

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

export function suscribirGuiaCerrada(oyente: () => void) {
  oyentes.add(oyente)
  return () => oyentes.delete(oyente)
}

export function guiaCerrada(): boolean {
  return cerrada
}

export function fijarGuiaCerrada(valor: boolean) {
  cerrada = valor
  try {
    if (valor) sessionStorage.setItem(CLAVE_SESION, 'true')
    else sessionStorage.removeItem(CLAVE_SESION)
  } catch {
    // Sin almacenamiento, la guía vuelve a salir al recargar la página.
  }
  oyentes.forEach((oyente) => oyente())
}

/** La guía vuelve a salir: en cada sesión nueva y al pedir volver a ver las
 * ayudas. */
export function reiniciarGuiaDeSesion() {
  fijarGuiaCerrada(false)
}

// Entrar, registrarse o salir es otra sesión, aunque la pestaña sea la misma
// (una sesión que caducó y se vuelve a iniciar desde /ingresar, u otra
// cuenta): no hereda la guía cerrada de la anterior.
alCambiarDeIdentidad(reiniciarGuiaDeSesion)
