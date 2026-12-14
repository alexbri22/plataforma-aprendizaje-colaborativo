import { describe, expect, it } from 'vitest'
import {
  fechasPorDefecto,
  periodicidadGenerada,
  recalcularCalendario,
  validarCambioDeFechas,
  type FechasActividad,
} from './fechasActividad.js'
import { generarPeriodos } from './periodos.js'

const ACTUALES: FechasActividad = {
  fechaLimiteInscripcion: '2026-12-07',
  fechaInicio: '2026-12-08',
  fechaTermino: '2027-01-04',
  plazoCierreDias: 7,
}
const HOY = '2026-12-01'

describe('fechasPorDefecto', () => {
  it('da una semana de inscripción, cuatro de trabajo desde el día siguiente y una para reconocer', () => {
    expect(fechasPorDefecto('2026-11-29')).toEqual({
      fechaLimiteInscripcion: '2026-12-06',
      fechaInicio: '2026-12-07',
      fechaTermino: '2027-01-03',
      plazoCierreDias: 7,
    })
  })

  it('las fechas por defecto pasan su propia validación', () => {
    const porDefecto = fechasPorDefecto(HOY)
    expect(validarCambioDeFechas(porDefecto, porDefecto, 'inscripcion', HOY)).toEqual({})
  })
})

describe('validarCambioDeFechas', () => {
  it('acepta mover el término más tarde durante el desarrollo', () => {
    expect(
      validarCambioDeFechas(ACTUALES, { fechaTermino: '2027-01-20' }, 'desarrollo', HOY),
    ).toEqual({})
  })

  it('no deja mover una fecha a antes de hoy', () => {
    expect(
      validarCambioDeFechas(ACTUALES, { fechaLimiteInscripcion: '2026-11-30' }, 'inscripcion', HOY),
    ).toEqual({ fechaLimiteInscripcion: 'No puede ser anterior a hoy.' })
  })

  it('no deja tocar la fecha de una etapa que ya pasó', () => {
    expect(
      validarCambioDeFechas(
        ACTUALES,
        { fechaLimiteInscripcion: '2026-12-10', fechaInicio: '2026-12-11' },
        'desarrollo',
        '2026-12-09',
      ),
    ).toEqual({
      fechaLimiteInscripcion: 'La inscripción ya cerró.',
      fechaInicio: 'El trabajo en equipo ya empezó.',
    })
    expect(validarCambioDeFechas(ACTUALES, { fechaTermino: '2027-02-01' }, 'cierre', HOY)).toEqual({
      fechaTermino: 'La actividad ya está en cierre.',
    })
  })

  it('en desarrollo, un inicio que todavía no llega se puede adelantar para cerrar antes', () => {
    // La inscripción se adelantó al 28 nov y los equipos se formaron antes
    // del inicio planeado (8 dic).
    const adelantadas = { ...ACTUALES, fechaLimiteInscripcion: '2026-11-28' }
    expect(
      validarCambioDeFechas(
        adelantadas,
        { fechaInicio: '2026-12-01', fechaTermino: '2026-12-02' },
        'desarrollo',
        HOY,
      ),
    ).toEqual({})
  })

  it('reenviar el mismo valor de una fecha bloqueada no es un cambio', () => {
    expect(
      validarCambioDeFechas(
        ACTUALES,
        { fechaInicio: ACTUALES.fechaInicio, plazoCierreDias: 10 },
        'cierre',
        '2027-01-06',
      ),
    ).toEqual({})
  })

  it('pone el error de orden en la fecha que se movió', () => {
    expect(
      validarCambioDeFechas(ACTUALES, { fechaTermino: '2026-12-08' }, 'inscripcion', HOY),
    ).toEqual({ fechaTermino: 'Debe ser posterior a la fecha de inicio.' })
    expect(
      validarCambioDeFechas(ACTUALES, { fechaInicio: '2027-01-05' }, 'inscripcion', HOY),
    ).toEqual({ fechaInicio: 'Debe ser anterior a la fecha de término.' })
    expect(
      validarCambioDeFechas(ACTUALES, { fechaLimiteInscripcion: '2027-01-04' }, 'inscripcion', HOY),
    ).toEqual({ fechaLimiteInscripcion: 'Debe ser anterior a la fecha de término.' })
  })

  it('en cierre, los días para reconocer no pueden dejar el fin antes de hoy', () => {
    expect(validarCambioDeFechas(ACTUALES, { plazoCierreDias: 2 }, 'cierre', '2027-01-08')).toEqual(
      { plazoCierreDias: 'El periodo para reconocer terminaría antes de hoy.' },
    )
    expect(validarCambioDeFechas(ACTUALES, { plazoCierreDias: 0 }, 'cierre', '2027-01-05')).toEqual(
      { plazoCierreDias: 'Debe ser un número entero mayor a cero.' },
    )
  })
})

describe('periodicidadGenerada', () => {
  const texto = (fecha: Date) => fecha.toISOString().slice(0, 10)
  const semanal = generarPeriodos(
    new Date('2026-12-08T00:00:00.000Z'),
    new Date('2027-01-04T00:00:00.000Z'),
    'semanal',
  ).map((p) => ({ inicio: texto(p.fechaInicio), fin: texto(p.fechaFin) }))

  it('reconoce un calendario tal como se generó', () => {
    expect(periodicidadGenerada(semanal, ACTUALES.fechaInicio, ACTUALES.fechaTermino)).toBe(
      'semanal',
    )
  })

  it('no reconoce uno con una fecha movida a mano, ni uno generado con otras fechas', () => {
    const movido = semanal.map((p, i) => (i === 1 ? { ...p, fin: '2026-12-23' } : p))
    expect(periodicidadGenerada(movido, ACTUALES.fechaInicio, ACTUALES.fechaTermino)).toBeNull()
    expect(periodicidadGenerada(semanal, '2026-12-09', ACTUALES.fechaTermino)).toBeNull()
    expect(periodicidadGenerada([], ACTUALES.fechaInicio, ACTUALES.fechaTermino)).toBeNull()
  })

  it('con solo las fechas de inicio (aplicaciones de un instrumento) también lo reconoce', () => {
    expect(
      periodicidadGenerada(
        semanal.map((p) => ({ inicio: p.inicio })),
        ACTUALES.fechaInicio,
        ACTUALES.fechaTermino,
      ),
    ).toBe('semanal')
  })
})

describe('recalcularCalendario', () => {
  const texto = (fecha: Date) => fecha.toISOString().slice(0, 10)
  const generar = (inicio: string, termino: string) =>
    generarPeriodos(
      new Date(`${inicio}T00:00:00.000Z`),
      new Date(`${termino}T00:00:00.000Z`),
      'semanal',
    ).map((p) => ({ orden: p.orden, inicio: texto(p.fechaInicio), fin: texto(p.fechaFin) }))
  const anteriores = { fechaInicio: '2026-12-08', fechaTermino: '2027-01-04' }
  const actuales = generar(anteriores.fechaInicio, anteriores.fechaTermino).map((p) => ({
    ...p,
    fijo: false,
  }))

  it('vuelve a generar con la misma periodicidad entre las fechas nuevas', () => {
    const nuevas = { fechaInicio: '2026-12-15', fechaTermino: '2027-01-18' }
    expect(recalcularCalendario(actuales, anteriores, nuevas)).toEqual(
      generar(nuevas.fechaInicio, nuevas.fechaTermino),
    )
  })

  it('al alargar el término conserva lo que ya empezó y agrega al final', () => {
    const empezados = actuales.map((p, i) => ({ ...p, fijo: i < 2 }))
    const nuevos = recalcularCalendario(empezados, anteriores, {
      fechaInicio: anteriores.fechaInicio,
      fechaTermino: '2027-01-25',
    })!
    expect(nuevos.slice(0, 2).map((p) => p.inicio)).toEqual(
      actuales.slice(0, 2).map((p) => p.inicio),
    )
    expect(nuevos.length).toBeGreaterThan(actuales.length)
  })

  it('se queda como está si algo que ya empezó cambiaría de fecha', () => {
    const empezados = actuales.map((p, i) => ({ ...p, fijo: i === 0 }))
    expect(
      recalcularCalendario(empezados, anteriores, {
        fechaInicio: '2026-12-10',
        fechaTermino: anteriores.fechaTermino,
      }),
    ).toBeNull()
  })

  it('se queda como está si se ajustó a mano', () => {
    const ajustado = actuales.map((p, i) => (i === 0 ? { ...p, fin: '2026-12-16' } : p))
    expect(
      recalcularCalendario(ajustado, anteriores, {
        fechaInicio: anteriores.fechaInicio,
        fechaTermino: '2027-01-25',
      }),
    ).toBeNull()
  })

  it('se queda como está si el calendario corto pudo ser de más de una periodicidad', () => {
    // Una semana: un solo periodo, igual para semanal, quincenal o mensual.
    const corto = { fechaInicio: '2026-12-08', fechaTermino: '2026-12-14' }
    const unico = [{ orden: 1, inicio: '2026-12-08', fin: '2026-12-14', fijo: false }]
    expect(recalcularCalendario(unico, corto, { ...corto, fechaTermino: '2027-02-28' })).toBeNull()
    // Si todas dan lo mismo entre las fechas nuevas, no hay nada que adivinar.
    expect(
      recalcularCalendario(unico, corto, { fechaInicio: '2026-12-09', fechaTermino: '2026-12-15' }),
    ).toEqual([{ orden: 1, inicio: '2026-12-09', fin: '2026-12-15' }])
  })

  it('se queda como está si las fechas nuevas pasarían del límite de periodos', () => {
    const nuevos = recalcularCalendario(actuales, anteriores, {
      fechaInicio: anteriores.fechaInicio,
      fechaTermino: '2030-01-01',
    })
    expect(nuevos).toBeNull()
  })

  it('conserva la numeración del calendario guardado', () => {
    const desdeCero = actuales.map((p) => ({ ...p, orden: p.orden - 1 }))
    const nuevos = recalcularCalendario(desdeCero, anteriores, {
      fechaInicio: anteriores.fechaInicio,
      fechaTermino: '2027-01-25',
    })!
    expect(nuevos[0].orden).toBe(0)
  })
})
