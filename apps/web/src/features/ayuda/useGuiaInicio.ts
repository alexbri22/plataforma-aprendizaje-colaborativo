import { useCallback, useSyncExternalStore } from 'react'
import { fijarGuiaCerrada, guiaCerrada, suscribirGuiaCerrada } from './guiaDeSesion'
import { usePistas } from './usePistas'

export { reiniciarGuiaDeSesion } from './guiaDeSesion'

export function useGuiaInicio() {
  const pistas = usePistas()
  const cerradaEnSesion = useSyncExternalStore(suscribirGuiaCerrada, guiaCerrada)
  const { marcar } = pistas

  // Estable: Modal reinicia el foco cada vez que cambia onCerrar.
  const cerrar = useCallback(
    (noVolverAMostrar: boolean) => {
      fijarGuiaCerrada(true)
      if (noVolverAMostrar) marcar('guia-inicio')
    },
    [marcar],
  )

  return { visible: pistas.pendiente('guia-inicio') && !cerradaEnSesion, cerrar }
}
