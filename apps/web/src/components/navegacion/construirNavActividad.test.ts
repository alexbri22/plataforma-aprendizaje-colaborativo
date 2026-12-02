import type { Equipo } from '@plataforma/shared'
import { describe, expect, it } from 'vitest'
import type { Actividad } from '../../features/actividades'
import { construirNavActividad, type ContextoNav, type NavActividad } from './construirNavActividad'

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

const EQUIPO: Equipo = {
  id: 'e1',
  nombre: 'Alfa',
  descripcionActividad: null,
  formaDeTrabajo: null,
  integrantes: [{ idMembresia: 'm1', idUsuario: 'u1', nombre: 'Luis Pérez', rol: 'participante' }],
}

function nav(a: Actividad, contexto: ContextoNav, extra: { equipo?: Equipo } = {}): NavActividad {
  return construirNavActividad({ actividad: a, contexto, ...extra })
}

const pestanas = (n: NavActividad) => n.pestanas.map((p) => p.etiqueta)
const marcada = (n: NavActividad) => n.pestanas.find((p) => p.activo)?.etiqueta
const enlace = (n: NavActividad, etiqueta: string) =>
  n.pestanas.find((p) => p.etiqueta === etiqueta)?.to
const etapas = (n: NavActividad) =>
  (n.etapas ?? []).map((e) => ({ etiqueta: e.etiqueta, estado: e.estado, vista: e.vista }))

describe('construirNavActividad: línea de etapas', () => {
  it('quien organiza ve Creación, Supervisión y Cierre, todas con enlace', () => {
    const n = nav(actividad(), { idActividad: 'a1', seccion: 'operacion' })
    expect(etapas(n)).toEqual([
      { etiqueta: 'Creación', estado: 'completada', vista: false },
      { etiqueta: 'Supervisión', estado: 'actual', vista: true },
      { etiqueta: 'Cierre', estado: 'futura', vista: false },
    ])
    expect((n.etapas ?? []).every((e) => e.to)).toBe(true)
  })

  it('quien participa las ve con sus propios nombres', () => {
    const n = nav(actividad({ rol: 'participante' }), { idActividad: 'a1', seccion: 'operacion' })
    expect(etapas(n).map((e) => e.etiqueta)).toEqual(['Inscripción', 'Desarrollo', 'Cierre'])
  })

  it('regresar a Creación durante la Supervisión marca Creación y muestra sus pestañas', () => {
    const n = nav(actividad(), { idActividad: 'a1', seccion: 'planificar' })
    expect(etapas(n).find((e) => e.vista)?.etiqueta).toBe('Creación')
    expect(pestanas(n)).toEqual(['Descripción', 'Planeación', 'Inscripción', 'Creación de equipos'])
    expect(marcada(n)).toBe('Planeación')
    expect(enlace(n, 'Creación de equipos')).toBe('/actividades/a1/creacion/equipos')
    // La última pestaña que se recuerda es solo la de la etapa en curso.
    expect(n.marcada).toBeUndefined()
  })

  it('en una etapa que todavía no empieza, las pestañas se ven pero ninguna se abre ni queda marcada', () => {
    const n = nav(actividad(), {
      idActividad: 'a1',
      seccion: 'resumen',
      pestana: ['cierre', 'publicacion'],
    })
    expect(etapas(n).find((e) => e.vista)?.etiqueta).toBe('Cierre')
    expect(pestanas(n)).toContain('Publicación de proyectos')
    expect(n.pestanas.every((p) => p.to === undefined && !p.activo && !p.menu)).toBe(true)
  })
})

describe('construirNavActividad: quien organiza', () => {
  it('en Supervisión ve sus pestañas y recuerda la que se está viendo', () => {
    const n = nav(actividad(), { idActividad: 'a1', seccion: 'equipos' })
    expect(pestanas(n)).toEqual([
      'Operación de la planeación',
      'Equipos',
      'Evaluación y retroalimentación',
    ])
    expect(marcada(n)).toBe('Equipos')
    expect(n.marcada).toEqual({ etapa: 'supervision', subetapa: 'equipos' })
  })

  it('debajo del nombre dice cuántos participan y cuándo cierra, o cuándo cerró', () => {
    expect(
      nav(actividad({ fechaTermino: '2026-12-12' }), { idActividad: 'a1', seccion: 'operacion' })
        .subtitulos,
    ).toEqual(['4 participantes', 'Cierra el 12 dic 2026'])
    expect(
      nav(actividad({ fase: 'cierre', fechaTermino: '2026-12-12' }), {
        idActividad: 'a1',
        seccion: 'cierre',
      }).subtitulos[1],
    ).toBe('Cerró el 12 dic 2026')
  })

  it('Otorgar reconocimientos queda sin enlace hasta que abre el ritual', () => {
    const cerrado = nav(actividad({ fase: 'cierre' }), { idActividad: 'a1', seccion: 'cierre' })
    expect(enlace(cerrado, 'Otorgar reconocimientos')).toBeUndefined()
    const abierto = construirNavActividad({
      actividad: actividad({ fase: 'cierre' }),
      contexto: { idActividad: 'a1', seccion: 'cierre' },
      ritual: { abierto: true, aplicados: false },
    })
    expect(enlace(abierto, 'Otorgar reconocimientos')).toBe(
      '/actividades/a1/cierre/reconocimientos',
    )
  })

  it('dentro de un equipo: Equipos marcado, el nombre del equipo y sus dos menús', () => {
    const n = nav(
      actividad({ configuracion: { bitacora_individual: 'guiada' } }),
      { idEquipo: 'e1', seccion: 'metas' },
      { equipo: EQUIPO },
    )
    expect(marcada(n)).toBe('Equipos')
    expect(n.equipo?.nombre).toBe('Alfa')
    expect(n.equipo?.volver.to).toBe('/actividades/a1/supervision/equipos')
    expect(n.equipo?.menus.map((m) => m.etiqueta)).toEqual(['Proyecto', 'Proceso colaborativo'])
    const proceso = n.equipo?.menus[1].menu ?? []
    expect(proceso.at(-1)?.etiqueta).toBe('Bitácoras')
  })

  it('sin bitácora habilitada el menú Proceso no ofrece Bitácoras', () => {
    const n = nav(
      actividad({ configuracion: {} }),
      { idEquipo: 'e1', seccion: 'metas' },
      { equipo: EQUIPO },
    )
    expect(n.equipo?.menus[1].menu?.map((s) => s.etiqueta)).not.toContain('Bitácoras')
  })

  it('en la bitácora de una persona, el menú dice de quién es', () => {
    const n = nav(
      actividad({ configuracion: { bitacora_individual: 'guiada' } }),
      { idEquipo: 'e1', seccion: 'bitacora-integrante', idMembresia: 'm1' },
      { equipo: EQUIPO },
    )
    const bitacoras = n.equipo?.menus[1].menu?.find((s) => s.clave === 'bitacoras')
    expect(bitacoras?.activo).toBe(true)
    expect(bitacoras?.etiquetaActual).toBe('Bitácora de Luis Pérez')
  })

  it('el menú Proyecto oculta lo deshabilitado salvo la sección en la que se está', () => {
    const configuracion = {
      espacio_equipo: JSON.stringify({
        metas: 'opcional',
        planeacion: 'deshabilitado',
        avances: 'deshabilitado',
        recursos: 'deshabilitado',
        producto: 'deshabilitado',
      }),
    }
    const n = nav(
      actividad({ configuracion }),
      { idEquipo: 'e1', seccion: 'avances' },
      { equipo: EQUIPO },
    )
    expect(n.equipo?.menus[0].menu?.map((s) => s.etiqueta)).toEqual(['Metas', 'Avances'])
  })
})

describe('construirNavActividad: Formación para quien organiza', () => {
  it('no es una pestaña: vive en Planeación', () => {
    const n = nav(actividad(), { idActividad: 'a1', seccion: 'resumen' })
    expect(pestanas(n)).not.toContain('Formación')
  })
})

describe('construirNavActividad: quien participa', () => {
  const participante = (extra: Partial<Actividad> = {}) =>
    actividad({ rol: 'participante', idMiEquipo: 'e1', ...extra })

  // INT-01 (Formación): los cursos que le asignaron, una pestaña de
  // Desarrollo.
  it('en Desarrollo tiene la pestaña Formación, que se marca al estar ahí', () => {
    const n = nav(participante(), { idActividad: 'a1', seccion: 'formacion' })
    expect(pestanas(n)).toContain('Formación')
    expect(enlace(n, 'Formación')).toBe('/actividades/a1/formacion')
    expect(marcada(n)).toBe('Formación')
    expect(n.marcada).toEqual({ etapa: 'supervision', subetapa: 'formacion' })
  })

  it('abierta desde Inscripción no marca ninguna pestaña ni muestra las de Desarrollo', () => {
    const n = nav(participante({ fase: 'inscripcion' }), {
      idActividad: 'a1',
      seccion: 'formacion',
    })
    expect(etapas(n).find((e) => e.vista)?.etiqueta).toBe('Inscripción')
    expect(pestanas(n)).not.toContain('Formación')
    expect(marcada(n)).toBeUndefined()
  })

  it('con cursos nuevos sin ver, la pestaña Formación lleva un aviso que lo explica', () => {
    const contexto = { idActividad: 'a1', seccion: 'operacion' } as const
    const formacion = (cursosNuevos?: number) =>
      construirNavActividad({ actividad: participante(), contexto, cursosNuevos }).pestanas.find(
        (p) => p.clave === 'formacion',
      )
    expect(formacion(2)?.aviso).toBe('2 cursos nuevos sin ver')
    expect(formacion(1)?.aviso).toBe('1 curso nuevo sin ver')
    expect(formacion()).not.toHaveProperty('aviso')
  })

  it('en Desarrollo, Proyecto y Proceso son menús con las secciones de su equipo', () => {
    const n = nav(participante({ configuracion: { bitacora_individual: 'libre' } }), {
      idEquipo: 'e1',
      seccion: 'metas',
    })
    expect(pestanas(n).slice(0, 2)).toEqual(['Proyecto', 'Proceso colaborativo'])
    expect(marcada(n)).toBe('Proyecto')
    expect(n.equipo).toBeUndefined()
    const proceso = n.pestanas.find((p) => p.clave === 'proceso')?.menu ?? []
    expect(proceso.at(-1)?.etiqueta).toBe('Mi bitácora')
  })

  it('al mirar otro equipo queda marcado Equipos y solo ve lo que el equipo produce', () => {
    const n = nav(
      participante(),
      { idEquipo: 'e2', seccion: 'metas' },
      { equipo: { ...EQUIPO, id: 'e2' } },
    )
    expect(marcada(n)).toBe('Equipos')
    expect(n.equipo?.menus.map((m) => m.etiqueta)).toEqual(['Proyecto'])
  })

  it('no ve pestañas exclusivas de quien organiza', () => {
    const n = nav(participante({ fase: 'cierre' }), { idActividad: 'a1', seccion: 'resultados' })
    expect(pestanas(n)).not.toContain('Confirmar cierre')
    expect(marcada(n)).toBe('Calificaciones')
  })

  it('debajo del nombre dice quién organiza y su equipo', () => {
    const n = construirNavActividad({
      actividad: participante(),
      contexto: { idActividad: 'a1', seccion: 'operacion' },
      miEquipo: EQUIPO,
    })
    expect(n.subtitulos).toEqual(['Organiza Ana', 'Equipo Alfa'])
  })
})
