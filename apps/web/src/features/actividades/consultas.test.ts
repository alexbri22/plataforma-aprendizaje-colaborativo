import { describe, expect, it } from 'vitest'
import { consultaDeActividad, filtrarPorConsulta } from './consultas'
import type { FaseActividad, RolActividad } from './tipos'

function act(rol: RolActividad, fase: FaseActividad) {
  return { rol, fase }
}

describe('consultaDeActividad', () => {
  it('reparte las que organizo por etapa', () => {
    expect(consultaDeActividad(act('organizador', 'configuracion'))).toBe('creacion')
    expect(consultaDeActividad(act('organizador', 'inscripcion'))).toBe('creacion')
    expect(consultaDeActividad(act('organizador', 'formacion_equipos'))).toBe('creacion')
    expect(consultaDeActividad(act('organizador', 'desarrollo'))).toBe('supervision')
    expect(consultaDeActividad(act('organizador', 'cierre'))).toBe('cierre')
  })

  it('trata a quien co-organiza como a quien organiza', () => {
    expect(consultaDeActividad(act('co-organizador', 'desarrollo'))).toBe('supervision')
  })

  it('junta las que participo sin importar la etapa', () => {
    for (const fase of ['inscripcion', 'desarrollo', 'cierre'] as const) {
      expect(consultaDeActividad(act('participante', fase))).toBe('participacion')
    }
  })

  it('manda a Archivadas las de los dos roles', () => {
    expect(consultaDeActividad(act('organizador', 'archivada'))).toBe('archivadas')
    expect(consultaDeActividad(act('participante', 'archivada'))).toBe('archivadas')
  })
})

describe('filtrarPorConsulta', () => {
  const lista = [
    act('organizador', 'inscripcion'),
    act('participante', 'desarrollo'),
    act('organizador', 'archivada'),
  ]

  it('"todas" no filtra', () => {
    expect(filtrarPorConsulta(lista, 'todas')).toHaveLength(3)
  })

  it('filtra por la consulta pedida', () => {
    expect(filtrarPorConsulta(lista, 'creacion')).toEqual([lista[0]])
    expect(filtrarPorConsulta(lista, 'participacion')).toEqual([lista[1]])
    expect(filtrarPorConsulta(lista, 'archivadas')).toEqual([lista[2]])
  })
})
