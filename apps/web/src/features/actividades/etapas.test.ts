import { describe, expect, it } from 'vitest'
import {
  etapaActual,
  etiquetaDeTarjeta,
  resolverSubetapa,
  subetapaInicial,
  subetapasDe,
} from './etapas'
import type { Actividad } from './tipos'

function actividad(sobrescribir: Partial<Actividad> = {}): Actividad {
  return {
    id: 'a1',
    nombre: 'Taller de ecología',
    objetivo: '',
    fase: 'desarrollo',
    rol: 'organizador',
    numParticipantes: 4,
    fechaClave: '',
    nombreOrganizador: 'Ana',
    capacidades: ['ajustar_periodos'],
    configuracion: {},
    ...sobrescribir,
  }
}

const CERRADO = { ritualAbierto: false }
const claves = (a: Actividad, etapa: Parameters<typeof subetapasDe>[1], ritualAbierto = false) =>
  subetapasDe(a, etapa, { ritualAbierto }).map((s) => s.clave)

describe('etapaActual', () => {
  it('agrupa las fases en las tres etapas; archivada se consulta en cierre', () => {
    expect(etapaActual({ fase: 'inscripcion' })).toBe('creacion')
    expect(etapaActual({ fase: 'formacion_equipos' })).toBe('creacion')
    expect(etapaActual({ fase: 'desarrollo' })).toBe('supervision')
    expect(etapaActual({ fase: 'cierre' })).toBe('cierre')
    expect(etapaActual({ fase: 'archivada' })).toBe('cierre')
  })
})

describe('subetapasDe', () => {
  it('quien organiza ve las subetapas acordadas en cada etapa', () => {
    const a = actividad()
    expect(claves(a, 'creacion')).toEqual(['descripcion', 'planeacion', 'inscripcion', 'equipos'])
    expect(claves(a, 'supervision')).toEqual(['planeacion', 'equipos', 'evaluacion'])
    expect(claves(a, 'cierre')).toEqual([
      'confirmar',
      'reconocimientos',
      'calificaciones',
      'publicacion',
    ])
  })

  it('sin capacidad de planificar no aparece Planeación en Creación', () => {
    expect(claves(actividad({ capacidades: [] }), 'creacion')).not.toContain('planeacion')
  })

  it('reconocimientos y calificaciones quedan sin enlace hasta que se pueden abrir', () => {
    const cierre = subetapasDe(actividad({ fase: 'cierre' }), 'cierre', CERRADO)
    expect(cierre.find((s) => s.clave === 'reconocimientos')?.disponible).toBe(false)
    expect(cierre.find((s) => s.clave === 'calificaciones')?.disponible).toBe(false)
  })

  it('quien participa ve Proyecto y Proceso solo si ya tiene equipo', () => {
    const p = actividad({ rol: 'participante' })
    expect(claves(p, 'supervision')).toEqual(['planeacion', 'equipos', 'evaluacion'])
    const conEquipo = { ...p, idMiEquipo: 'e1', configuracion: { metas: 'habilitada' } }
    expect(claves(conEquipo, 'supervision').slice(0, 2)).toEqual(['proyecto', 'proceso'])
  })

  it('quien participa no ve Creación de equipos si los arma quien organiza', () => {
    const p = actividad({ rol: 'participante', configuracion: { formacion_equipos: 'manual' } })
    expect(claves(p, 'creacion')).toEqual(['descripcion'])
  })
})

describe('subetapaInicial', () => {
  it('en cierre abre reconocimientos si el ritual está abierto', () => {
    const a = actividad({ fase: 'cierre' })
    expect(subetapaInicial(a, 'cierre', { ritualAbierto: true })).toBe('reconocimientos')
    expect(subetapaInicial(a, 'cierre', CERRADO)).toBe('confirmar')
  })
})

describe('resolverSubetapa', () => {
  it('muestra una subetapa de la etapa actual', () => {
    expect(resolverSubetapa(actividad(), 'supervision', 'equipos', CERRADO)).toEqual({
      tipo: 'mostrar',
      etapa: 'supervision',
      subetapa: 'equipos',
    })
  })

  it('redirige a la etapa actual si se pide otra', () => {
    expect(resolverSubetapa(actividad(), 'cierre', 'publicacion', CERRADO)).toEqual({
      tipo: 'redirigir',
      to: '/actividades/a1/supervision/planeacion',
    })
  })

  it('redirige a la primera pestaña si la subetapa no existe o no está disponible', () => {
    expect(resolverSubetapa(actividad(), 'supervision', 'nada', CERRADO)).toEqual({
      tipo: 'redirigir',
      to: '/actividades/a1/supervision/planeacion',
    })
    expect(
      resolverSubetapa(actividad({ fase: 'cierre' }), 'cierre', 'calificaciones', CERRADO),
    ).toEqual({ tipo: 'redirigir', to: '/actividades/a1/cierre/confirmar' })
  })

  it('sin etapa lleva a la pestaña inicial de la etapa actual', () => {
    expect(
      resolverSubetapa(actividad({ fase: 'inscripcion' }), undefined, undefined, CERRADO),
    ).toEqual({ tipo: 'redirigir', to: '/actividades/a1/creacion/descripcion' })
  })

  it('en supervisión, quien organiza todavía abre Planeación y Creación de equipos', () => {
    expect(resolverSubetapa(actividad(), 'creacion', 'planeacion', CERRADO).tipo).toBe('mostrar')
    expect(resolverSubetapa(actividad(), 'creacion', 'equipos', CERRADO).tipo).toBe('mostrar')
    expect(resolverSubetapa(actividad(), 'creacion', 'inscripcion', CERRADO).tipo).toBe('redirigir')
    // Quien participa sí puede: es una etapa que ya pasó.
    const participante = actividad({ rol: 'participante' })
    expect(resolverSubetapa(participante, 'creacion', 'equipos', CERRADO).tipo).toBe('mostrar')
  })

  it('Proyecto y Proceso llevan al espacio del propio equipo', () => {
    const p = actividad({
      rol: 'participante',
      idMiEquipo: 'e1',
      configuracion: { metas: 'habilitada' },
    })
    expect(resolverSubetapa(p, 'supervision', 'proceso', CERRADO)).toEqual({
      tipo: 'redirigir',
      to: '/equipos/e1/proceso/definicion_responsabilidades',
    })
    expect(resolverSubetapa(p, 'supervision', 'proyecto', CERRADO)).toEqual({
      tipo: 'redirigir',
      to: '/equipos/e1/metas',
    })
  })
})

describe('subetapaInicial con preferida', () => {
  it('abre la última pestaña vista si sigue disponible', () => {
    const a = actividad()
    expect(
      subetapaInicial(a, 'supervision', { ritualAbierto: false, preferida: 'evaluacion' }),
    ).toBe('evaluacion')
    const cierre = actividad({ fase: 'cierre' })
    expect(
      subetapaInicial(cierre, 'cierre', { ritualAbierto: false, preferida: 'calificaciones' }),
    ).toBe('confirmar')
  })
})

describe('etiquetaDeTarjeta', () => {
  it('en creación, quien organiza ve la subetapa de su estado real', () => {
    expect(etiquetaDeTarjeta({ rol: 'organizador', fase: 'inscripcion' }, null)?.texto).toBe(
      'Inscripción',
    )
    expect(etiquetaDeTarjeta({ rol: 'organizador', fase: 'formacion_equipos' }, null)?.texto).toBe(
      'Creación de equipos',
    )
  })

  it('en supervisión y cierre usa la última pestaña abierta, o la inicial', () => {
    const a = { rol: 'organizador' as const, fase: 'desarrollo' as const }
    expect(etiquetaDeTarjeta(a, null)?.texto).toBe('De la planeación')
    expect(etiquetaDeTarjeta(a, { etapa: 'supervision', subetapa: 'evaluacion' })).toEqual({
      texto: 'Evaluación y retroalimentación',
      indice: 2,
    })
    // Lo guardado en otra etapa ya no cuenta.
    expect(
      etiquetaDeTarjeta(
        { rol: 'organizador', fase: 'cierre' },
        { etapa: 'supervision', subetapa: 'equipos' },
      )?.texto,
    ).toBe('Confirmar cierre')
  })

  it('quien participa ve la etapa, y una archivada no lleva subetapa', () => {
    expect(etiquetaDeTarjeta({ rol: 'participante', fase: 'desarrollo' }, null)?.texto).toBe(
      'Desarrollo',
    )
    expect(etiquetaDeTarjeta({ rol: 'participante', fase: 'inscripcion' }, null)?.texto).toBe(
      'Inscripción',
    )
    expect(etiquetaDeTarjeta({ rol: 'organizador', fase: 'archivada' }, null)).toBeNull()
  })
})

describe('etapas pasadas para quien participa', () => {
  const p = actividad({ rol: 'participante', fase: 'cierre' })

  it('puede regresar a una etapa que ya pasó', () => {
    expect(resolverSubetapa(p, 'creacion', 'descripcion', CERRADO)).toEqual({
      tipo: 'mostrar',
      etapa: 'creacion',
      subetapa: 'descripcion',
    })
  })

  it('no puede adelantarse a una etapa futura', () => {
    const enDesarrollo = actividad({ rol: 'participante', fase: 'desarrollo' })
    expect(resolverSubetapa(enDesarrollo, 'cierre', 'calificaciones', CERRADO).tipo).toBe(
      'redirigir',
    )
  })

  it('quien organiza sigue sin poder abrir etapas pasadas', () => {
    const o = actividad({ fase: 'cierre' })
    expect(resolverSubetapa(o, 'creacion', 'descripcion', CERRADO).tipo).toBe('redirigir')
  })
})
