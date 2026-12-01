import { describe, expect, it } from 'vitest'
import { formatearPorcentaje, formatearPuntaje, textoDePuntaje } from './formatoPuntaje'

describe('formatearPuntaje', () => {
  it('toda calificación lleva un decimal, aunque sea entera', () => {
    expect(formatearPuntaje(87.17)).toBe('87.2')
    expect(formatearPuntaje(90.5)).toBe('90.5')
    expect(formatearPuntaje(95)).toBe('95.0')
  })
})

describe('formatearPorcentaje', () => {
  it('los pesos van sin decimales de relleno y con hasta dos', () => {
    expect(formatearPorcentaje(40)).toBe('40')
    expect(formatearPorcentaje(6.8)).toBe('6.8')
    // Cinco de 1.36 suman los 6.8 del aspecto; con un decimal sumaban 7.
    expect(formatearPorcentaje(1.36)).toBe('1.36')
  })
})

describe('textoDePuntaje', () => {
  it('dice el valor, o si está pendiente o no aplica', () => {
    expect(textoDePuntaje({ estado: 'valor', valor: 80 })).toBe('80.0')
    expect(textoDePuntaje({ estado: 'pendiente' })).toBe('Pendiente')
    expect(textoDePuntaje({ estado: 'no_aplica' })).toBe('No aplica')
  })
})
