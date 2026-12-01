import {
  FUNCIONES_SEGUIMIENTO,
  serializarEstadoEspacioEquipo,
  type EstadoEspacioEquipo,
} from '@plataforma/shared'
import { describe, expect, it } from 'vitest'
import { COMPROBADORES_DE_DATOS, evaluarCambioEnCurso } from './cambiosDeFuncion.js'

const CON_DATOS = 'Ya tiene datos.'
const espacio = (e: EstadoEspacioEquipo) => serializarEstadoEspacioEquipo(e)

describe('evaluarCambioEnCurso', () => {
  it('habilitar una función deshabilitada siempre se permite, tenga o no datos', () => {
    expect(
      evaluarCambioEnCurso('bitacora_individual', 'deshabilitada', 'habilitada', CON_DATOS),
    ).toEqual({ permitido: true })
    expect(evaluarCambioEnCurso('calificacion', 'deshabilitada', 'rubrica', null)).toEqual({
      permitido: true,
    })
  })

  it('deshabilitar o cambiar de modo sin datos se permite', () => {
    expect(
      evaluarCambioEnCurso('bitacora_individual', 'habilitada', 'deshabilitada', null),
    ).toEqual({ permitido: true })
    expect(evaluarCambioEnCurso('calificacion', 'directa', 'rubrica', null)).toEqual({
      permitido: true,
    })
  })

  it('deshabilitar o cambiar de modo con datos se impide, con el motivo', () => {
    expect(
      evaluarCambioEnCurso('bitacora_individual', 'habilitada', 'deshabilitada', CON_DATOS),
    ).toEqual({ permitido: false, motivo: CON_DATOS })
    expect(evaluarCambioEnCurso('calificacion', 'directa', 'rubrica', CON_DATOS)).toEqual({
      permitido: false,
      motivo: CON_DATOS,
    })
  })

  it('no cambiar nada nunca es un problema', () => {
    expect(evaluarCambioEnCurso('calificacion', 'directa', 'directa', CON_DATOS)).toEqual({
      permitido: true,
    })
  })

  it('espacio_equipo: habilitar un elemento deshabilitado es libre aunque otro tenga contenido', () => {
    const antes = espacio({
      metas: 'opcional',
      planeacion: 'opcional',
      avances: 'deshabilitado',
      recursos: 'deshabilitado',
      producto: 'opcional',
    })
    const despues = espacio({
      metas: 'opcional',
      planeacion: 'opcional',
      avances: 'opcional',
      recursos: 'deshabilitado',
      producto: 'opcional',
    })
    expect(evaluarCambioEnCurso('espacio_equipo', antes, despues, CON_DATOS)).toEqual({
      permitido: true,
    })
  })

  // Cada elemento se juzga por separado (revisión del 30 nov).
  const TODOS_OPCIONALES = espacio({
    metas: 'opcional',
    planeacion: 'opcional',
    avances: 'opcional',
    recursos: 'opcional',
    producto: 'opcional',
  })

  it('espacio_equipo: pasar un elemento con contenido entre opcional y obligatorio se permite', () => {
    const despues = espacio({
      metas: 'obligatorio',
      planeacion: 'opcional',
      avances: 'opcional',
      recursos: 'opcional',
      producto: 'opcional',
    })
    expect(
      evaluarCambioEnCurso(
        'espacio_equipo',
        TODOS_OPCIONALES,
        despues,
        CON_DATOS,
        new Set(['metas']),
      ),
    ).toEqual({ permitido: true })
  })

  it('espacio_equipo: deshabilitar un elemento solo se impide si ese elemento tiene contenido', () => {
    const sinMetas = espacio({
      metas: 'deshabilitado',
      planeacion: 'opcional',
      avances: 'opcional',
      recursos: 'opcional',
      producto: 'opcional',
    })
    expect(
      evaluarCambioEnCurso(
        'espacio_equipo',
        TODOS_OPCIONALES,
        sinMetas,
        CON_DATOS,
        new Set(['metas']),
      ),
    ).toEqual({ permitido: false, motivo: 'Metas ya tiene contenido: no puede deshabilitarse.' })
    // Otro elemento tiene contenido, pero Metas no: sí se puede.
    expect(
      evaluarCambioEnCurso(
        'espacio_equipo',
        TODOS_OPCIONALES,
        sinMetas,
        CON_DATOS,
        new Set(['avances']),
      ),
    ).toEqual({ permitido: true })
  })

  it('espacio_equipo: varios bloqueados se nombran juntos', () => {
    const sinDos = espacio({
      metas: 'deshabilitado',
      planeacion: 'opcional',
      avances: 'deshabilitado',
      recursos: 'opcional',
      producto: 'opcional',
    })
    expect(
      evaluarCambioEnCurso(
        'espacio_equipo',
        TODOS_OPCIONALES,
        sinDos,
        CON_DATOS,
        new Set(['metas', 'avances']),
      ),
    ).toEqual({
      permitido: false,
      motivo: 'Metas, Avances ya tienen contenido: no pueden deshabilitarse.',
    })
  })

  it('formacion_equipos, con su motivo fijo, no cambia una vez cerrada', () => {
    expect(
      evaluarCambioEnCurso('formacion_equipos', 'autogestionado', 'manual', CON_DATOS),
    ).toEqual({ permitido: false, motivo: CON_DATOS })
  })
})

describe('COMPROBADORES_DE_DATOS', () => {
  it('tiene un comprobador por cada función del catálogo, para que ninguna se olvide', () => {
    expect(Object.keys(COMPROBADORES_DE_DATOS).sort()).toEqual([...FUNCIONES_SEGUIMIENTO].sort())
  })
})
