import { describe, expect, it } from 'vitest'
import { borradorSinTexto, borradorVacio, validarBorrador } from './borradorBitacora'

describe('borrador de bitácora', () => {
  it('nace con la forma de su formato, incluido el de enlace', () => {
    expect(borradorVacio('guiada')).toEqual({ respuestas: {} })
    expect(borradorVacio('libre')).toEqual({ contenido: '' })
    expect(borradorVacio('enlace')).toEqual({ enlace: '' })
  })

  it('sabe si todavía no tiene nada escrito', () => {
    expect(borradorSinTexto({ enlace: '  ' })).toBe(true)
    expect(borradorSinTexto({ enlace: 'https://docs.example.com/mi-bitacora' })).toBe(false)
  })

  it('un enlace debe ser completo y con https', () => {
    expect(validarBorrador({ enlace: 'https://docs.example.com/mi-bitacora' })).toEqual({
      enlace: 'https://docs.example.com/mi-bitacora',
    })
    expect(validarBorrador({ enlace: '' })).toEqual({
      errores: { enlace: 'Pega el enlace a tu archivo.' },
    })
    expect(validarBorrador({ enlace: 'docs.example.com' })).toEqual({
      errores: { enlace: 'Debe ser un enlace completo que empiece con https://' },
    })
  })
})
