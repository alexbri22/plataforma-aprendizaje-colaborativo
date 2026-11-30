import type { EstadoPuntaje } from '@plataforma/shared'

// Todas las calificaciones y puntajes con un decimal, siempre (87.2, 90.5,
// 95.0): con decimales variables una lista se leía dispareja.
const FORMATO_PUNTAJE = new Intl.NumberFormat('es-MX', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

// Los pesos son porcentajes de la calificación, no calificaciones: sin
// decimales de relleno (40 %, 13.3 %).
const FORMATO_PORCENTAJE = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 })

/** Un puntaje o una calificación, con un decimal. */
export function formatearPuntaje(valor: number): string {
  return FORMATO_PUNTAJE.format(valor)
}

/** Un peso o porcentaje de la calificación, con a lo más un decimal. */
export function formatearPorcentaje(valor: number): string {
  return FORMATO_PORCENTAJE.format(valor)
}

/** El estado de un instrumento para leerlo (nucleo §10.3). */
export function textoDePuntaje(puntaje: EstadoPuntaje): string {
  if (puntaje.estado === 'valor') return formatearPuntaje(puntaje.valor)
  return puntaje.estado === 'pendiente' ? 'Pendiente' : 'No aplica'
}
