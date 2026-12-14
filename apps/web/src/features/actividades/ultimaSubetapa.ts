import { useSyncExternalStore } from 'react'
import type { EtapaActividad, Subetapa, UltimaSubetapa } from './etapas'

// La última pestaña que la persona abrió en cada actividad: la tarjeta la
// muestra como etiqueta y abrir la actividad lleva ahí. Es una comodidad del
// navegador: sin almacenamiento, todo arranca en la pestaña inicial.
const clave = (idActividad: string) => `co3.actividad.${idActividad}.subetapa`

export function leerUltimaSubetapa(idActividad: string): UltimaSubetapa | null {
  try {
    const guardado = localStorage.getItem(clave(idActividad))
    if (!guardado) return null
    const [etapa, subetapa] = guardado.split('/')
    return { etapa: etapa as EtapaActividad, subetapa: subetapa as Subetapa }
  } catch {
    return null
  }
}

export function guardarUltimaSubetapa(
  idActividad: string,
  etapa: EtapaActividad,
  subetapa: Subetapa,
) {
  try {
    localStorage.setItem(clave(idActividad), `${etapa}/${subetapa}`)
  } catch {
    // Sin almacenamiento solo no se recuerda.
  }
}

// El último equipo que quien organiza revisó en Proyecto o Proceso: las
// pestañas y el selector de equipo vuelven a él.
const claveEquipo = (idActividad: string) => `co3.actividad.${idActividad}.equipo`

export function leerEquipoSupervisado(idActividad: string): string | null {
  try {
    return localStorage.getItem(claveEquipo(idActividad))
  } catch {
    return null
  }
}

// Quien lo guarda (el selector, Retroalimentación) avisa a quien lo lee (los
// menús Proyecto y Proceso): sin el aviso, los menús seguirían en el equipo
// anterior hasta el siguiente render.
const suscriptores = new Set<() => void>()

export function guardarEquipoSupervisado(idActividad: string, idEquipo: string) {
  if (leerEquipoSupervisado(idActividad) === idEquipo) return
  try {
    localStorage.setItem(claveEquipo(idActividad), idEquipo)
  } catch {
    // Sin almacenamiento solo no se recuerda.
  }
  suscriptores.forEach((avisar) => avisar())
}

function suscribir(avisar: () => void) {
  suscriptores.add(avisar)
  return () => {
    suscriptores.delete(avisar)
  }
}

export function useEquipoSupervisado(idActividad: string): string | null {
  return useSyncExternalStore(suscribir, () =>
    idActividad ? leerEquipoSupervisado(idActividad) : null,
  )
}
