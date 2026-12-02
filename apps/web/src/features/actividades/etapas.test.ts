import { describe, expect, it } from 'vitest'
import {
  destinoSubetapa,
  etapaActual,
  etapaFutura,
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
    configuracion: { calificacion: 'habilitada', insignias: 'organizador_y_participantes' },
    ...sobrescribir,
  }
}

const CERRADO = { ritualAbierto: false }
const claves = (a: Actividad, etapa: Parameters<typeof subetapasDe>[1], ritualAbierto = false) =>
  subetapasDe(a, etapa, { ritualAbierto }).map((s) => s.clave)

describe('etapaActual y etapaFutura', () => {
  it('agrupa las fases en las tres etapas; archivada se consulta en cierre', () => {
    expect(etapaActual({ fase: 'inscripcion' })).toBe('creacion')
    expect(etapaActual({ fase: 'formacion_equipos' })).toBe('creacion')
    expect(etapaActual({ fase: 'desarrollo' })).toBe('supervision')
    expect(etapaActual({ fase: 'cierre' })).toBe('cierre')
    expect(etapaActual({ fase: 'archivada' })).toBe('cierre')
  })

  it('solo las etapas que todavía no empiezan son futuras', () => {
    const enDesarrollo = { fase: 'desarrollo' as const }
    expect(etapaFutura(enDesarrollo, 'creacion')).toBe(false)
    expect(etapaFutura(enDesarrollo, 'supervision')).toBe(false)
    expect(etapaFutura(enDesarrollo, 'cierre')).toBe(true)
    expect(etapaFutura({ fase: 'archivada' }, 'cierre')).toBe(false)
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

  it('las pestañas de Supervisión se llaman Operación de la planeación y Equipos', () => {
    const etiquetas = subetapasDe(actividad(), 'supervision', CERRADO).map((s) => s.etiqueta)
    expect(etiquetas).toEqual([
      'Operación de la planeación',
      'Equipos',
      'Evaluación y retroalimentación',
    ])
  })

  it('sin capacidad de planificar no aparece Planeación en Creación', () => {
    expect(claves(actividad({ capacidades: [] }), 'creacion')).not.toContain('planeacion')
  })

  it('una función deshabilitada no aparece; lo que todavía no llega, sin enlace', () => {
    const sinFunciones = actividad({ fase: 'cierre', configuracion: {} })
    expect(claves(sinFunciones, 'cierre')).toEqual(['confirmar', 'publicacion'])
    const cierre = subetapasDe(actividad({ fase: 'cierre' }), 'cierre', CERRADO)
    expect(cierre.find((s) => s.clave === 'reconocimientos')?.disponible).toBe(false)
    expect(cierre.find((s) => s.clave === 'calificaciones')?.disponible).toBe(true)
  })

  it('quien participa ve Proyecto y Proceso solo si ya tiene equipo', () => {
    const p = actividad({ rol: 'participante' })
    expect(claves(p, 'supervision')).toEqual(['formacion', 'planeacion', 'equipos', 'evaluacion'])
    const conEquipo = { ...p, idMiEquipo: 'e1', configuracion: {} }
    expect(claves(conEquipo, 'supervision').slice(0, 3)).toEqual([
      'proyecto',
      'proceso',
      'formacion',
    ])
  })

  it('Formación es una pestaña de Desarrollo para quien participa, no para quien organiza', () => {
    const p = actividad({ rol: 'participante' })
    expect(destinoSubetapa(p, 'supervision', 'formacion')).toBe('/actividades/a1/formacion')
    expect(resolverSubetapa(p, 'supervision', 'formacion', CERRADO)).toEqual({
      tipo: 'redirigir',
      to: '/actividades/a1/formacion',
    })
    expect(claves(actividad(), 'supervision')).not.toContain('formacion')
    expect(claves(actividad(), 'creacion')).not.toContain('formacion')
  })

  it('quien participa no ve Conformación de equipos si los arma quien organiza', () => {
    const p = actividad({ rol: 'participante', configuracion: { formacion_equipos: 'manual' } })
    expect(claves(p, 'creacion')).toEqual(['descripcion'])
  })

  it('quien participa ve Otorgar reconocimientos solo con el ritual abierto y la función habilitada', () => {
    const p = actividad({ rol: 'participante', fase: 'cierre' })
    expect(claves(p, 'cierre')).toEqual(['calificaciones', 'publicacion'])
    expect(claves(p, 'cierre', true)[0]).toBe('reconocimientos')
    const sinInsignias = actividad({ rol: 'participante', fase: 'cierre', configuracion: {} })
    expect(claves(sinInsignias, 'cierre', true)).toEqual(['publicacion'])
  })
})

describe('subetapaInicial', () => {
  it('en cierre abre reconocimientos si el ritual está abierto', () => {
    const a = actividad({ fase: 'cierre' })
    expect(subetapaInicial(a, 'cierre', { ritualAbierto: true })).toBe('reconocimientos')
    expect(subetapaInicial(a, 'cierre', CERRADO)).toBe('confirmar')
  })

  it('con los reconocimientos deshabilitados no abre una pestaña que no existe', () => {
    const sinInsignias = actividad({
      fase: 'cierre',
      configuracion: { calificacion: 'habilitada' },
    })
    expect(subetapaInicial(sinInsignias, 'cierre', { ritualAbierto: true })).toBe('confirmar')
    const participa = actividad({ rol: 'participante', fase: 'cierre', configuracion: {} })
    expect(resolverSubetapa(participa, undefined, undefined, { ritualAbierto: true })).toEqual({
      tipo: 'redirigir',
      to: '/actividades/a1/cierre/publicacion',
    })
  })

  it('abre la última pestaña vista si sigue disponible', () => {
    expect(
      subetapaInicial(actividad(), 'supervision', {
        ritualAbierto: false,
        preferida: 'evaluacion',
      }),
    ).toBe('evaluacion')
    // Otorgar reconocimientos sin el ritual abierto no está disponible.
    expect(
      subetapaInicial(actividad({ fase: 'cierre' }), 'cierre', {
        ritualAbierto: false,
        preferida: 'reconocimientos',
      }),
    ).toBe('confirmar')
  })
})

describe('destinoSubetapa', () => {
  it('Proyecto y Proceso llevan al espacio del propio equipo', () => {
    const p = actividad({
      rol: 'participante',
      idMiEquipo: 'e1',
      configuracion: {},
    })
    expect(destinoSubetapa(p, 'supervision', 'proyecto')).toBe('/equipos/e1/metas')
    expect(destinoSubetapa(p, 'supervision', 'proceso')).toBe(
      '/equipos/e1/proceso/definicion_responsabilidades',
    )
  })

  it('en una etapa que todavía no empieza, todo lleva a su aviso', () => {
    const p = actividad({
      rol: 'participante',
      fase: 'formacion_equipos',
      idMiEquipo: 'e1',
      configuracion: {},
    })
    expect(destinoSubetapa(p, 'supervision', 'proyecto')).toBe(
      '/actividades/a1/supervision/proyecto',
    )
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

  it('quien organiza regresa a una etapa pasada: Planeación y Creación de equipos en Supervisión', () => {
    for (const subetapa of ['planeacion', 'equipos', 'inscripcion', 'descripcion']) {
      expect(resolverSubetapa(actividad(), 'creacion', subetapa, CERRADO)).toEqual({
        tipo: 'mostrar',
        etapa: 'creacion',
        subetapa,
      })
    }
  })

  it('quien participa también regresa a una etapa pasada', () => {
    const p = actividad({ rol: 'participante', fase: 'cierre' })
    expect(resolverSubetapa(p, 'creacion', 'descripcion', CERRADO).tipo).toBe('mostrar')
  })

  it('una etapa que todavía no empieza se abre, para mostrar su aviso', () => {
    expect(resolverSubetapa(actividad(), 'cierre', 'publicacion', CERRADO)).toEqual({
      tipo: 'mostrar',
      etapa: 'cierre',
      subetapa: 'publicacion',
    })
    // Proyecto, en Desarrollo futuro, no redirige al espacio del equipo.
    const p = actividad({
      rol: 'participante',
      fase: 'formacion_equipos',
      idMiEquipo: 'e1',
      configuracion: {},
    })
    expect(resolverSubetapa(p, 'supervision', 'proyecto', CERRADO).tipo).toBe('mostrar')
  })

  it('redirige a la primera pestaña si la subetapa no existe o no está disponible', () => {
    expect(resolverSubetapa(actividad(), 'supervision', 'nada', CERRADO)).toEqual({
      tipo: 'redirigir',
      to: '/actividades/a1/supervision/planeacion',
    })
    expect(
      resolverSubetapa(actividad({ fase: 'cierre' }), 'cierre', 'reconocimientos', CERRADO),
    ).toEqual({ tipo: 'redirigir', to: '/actividades/a1/cierre/confirmar' })
  })

  it('sin etapa lleva a la pestaña inicial de la etapa actual', () => {
    expect(
      resolverSubetapa(actividad({ fase: 'inscripcion' }), undefined, undefined, CERRADO),
    ).toEqual({ tipo: 'redirigir', to: '/actividades/a1/creacion/descripcion' })
  })

  it('Proyecto y Proceso de la etapa en curso llevan al espacio del propio equipo', () => {
    const p = actividad({
      rol: 'participante',
      idMiEquipo: 'e1',
      configuracion: {},
    })
    expect(resolverSubetapa(p, 'supervision', 'proyecto', CERRADO)).toEqual({
      tipo: 'redirigir',
      to: '/equipos/e1/metas',
    })
  })
})

describe('etiquetaDeTarjeta', () => {
  it('quien organiza ve la última pestaña abierta en la etapa en curso, en cualquier etapa', () => {
    const enCreacion = { rol: 'organizador' as const, fase: 'inscripcion' as const }
    expect(
      etiquetaDeTarjeta(enCreacion, { etapa: 'creacion', subetapa: 'planeacion' })?.texto,
    ).toBe('Planeación')
    const enDesarrollo = { rol: 'organizador' as const, fase: 'desarrollo' as const }
    expect(
      etiquetaDeTarjeta(enDesarrollo, { etapa: 'supervision', subetapa: 'evaluacion' }),
    ).toEqual({ texto: 'Evaluación y retroalimentación', indice: 2 })
  })

  it('sin pestaña guardada: en creación la de su fase, en las demás la primera', () => {
    expect(etiquetaDeTarjeta({ rol: 'organizador', fase: 'inscripcion' }, null)?.texto).toBe(
      'Inscripción',
    )
    expect(etiquetaDeTarjeta({ rol: 'organizador', fase: 'formacion_equipos' }, null)?.texto).toBe(
      'Creación de equipos',
    )
    expect(etiquetaDeTarjeta({ rol: 'organizador', fase: 'desarrollo' }, null)?.texto).toBe(
      'Operación de la planeación',
    )
    // Lo guardado en otra etapa ya no cuenta.
    expect(
      etiquetaDeTarjeta(
        { rol: 'organizador', fase: 'cierre' },
        { etapa: 'supervision', subetapa: 'equipos' },
      )?.texto,
    ).toBe('Confirmar cierre')
  })

  it('en la vista general antepone la etapa', () => {
    expect(
      etiquetaDeTarjeta(
        { rol: 'organizador', fase: 'cierre' },
        { etapa: 'cierre', subetapa: 'publicacion' },
        true,
      )?.texto,
    ).toBe('Cierre · Publicación de proyectos')
  })

  it('quien participa ve la etapa, y una archivada no lleva subetapa', () => {
    expect(etiquetaDeTarjeta({ rol: 'participante', fase: 'desarrollo' }, null)?.texto).toBe(
      'Desarrollo',
    )
    expect(etiquetaDeTarjeta({ rol: 'participante', fase: 'inscripcion' }, null, true)?.texto).toBe(
      'Inscripción',
    )
    expect(etiquetaDeTarjeta({ rol: 'organizador', fase: 'archivada' }, null)).toBeNull()
  })
})
