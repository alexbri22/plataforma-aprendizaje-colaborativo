import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '../data/prisma.js'
import { app, actividadEnFormacion, asignar, idEquipoCreado, limpiarBD } from './equiposFixtures.js'

// Revisión del 30 nov: lo que quien organiza puede ajustar con la actividad
// en marcha (cada elemento del espacio de equipo por separado, las opciones
// bloqueadas que ve Planeación, crear un calendario que no había), la
// bitácora de formato enlace y los reconocimientos agrupados por equipo.

beforeEach(limpiarBD)

afterAll(async () => {
  await prisma.$disconnect()
})

const HOY = new Date()
const dia = (desplazamiento: number) => {
  const d = new Date(Date.UTC(HOY.getUTCFullYear(), HOY.getUTCMonth(), HOY.getUTCDate()))
  d.setUTCDate(d.getUTCDate() + desplazamiento)
  return d
}

const TODOS_OPCIONALES = {
  metas: 'opcional',
  planeacion: 'opcional',
  avances: 'opcional',
  recursos: 'opcional',
  producto: 'opcional',
}

// Dos participantes, cada uno en su equipo, ya en desarrollo, con el espacio
// de equipo en opcional y una meta escrita por el equipo Alfa.
async function enDesarrolloConUnaMeta() {
  const e = await actividadEnFormacion(2)
  const alfa = await idEquipoCreado(e.id, e.organizador.cookie, 'Alfa')
  const beta = await idEquipoCreado(e.id, e.organizador.cookie, 'Beta')
  await asignar(alfa, e.participantes[0].idMembresia, e.organizador.cookie)
  await asignar(beta, e.participantes[1].idMembresia, e.organizador.cookie)
  await prisma.actividad.update({
    where: { idActividad: e.id },
    data: { estado: 'desarrollo', fechaInicio: dia(-30), fechaTermino: dia(30) },
  })
  await prisma.configuracionFuncion.update({
    where: { idActividad_funcion: { idActividad: e.id, funcion: 'espacio_equipo' } },
    data: { estado: JSON.stringify(TODOS_OPCIONALES) },
  })
  const meta = await request(app)
    .post(`/api/equipos/${alfa}/elementos`)
    .set('Cookie', e.participantes[0].cookie)
    .send({ tipo: 'metas', contenido: 'Medir el consumo de agua en casa.' })
  expect(meta.status).toBe(201)
  return { ...e, alfa, beta }
}

const configurarEspacio = (id: string, cookie: string, cambios: Record<string, string>) =>
  request(app)
    .put(`/api/actividades/${id}/configuracion/espacio_equipo`)
    .set('Cookie', cookie)
    .send({ ...TODOS_OPCIONALES, ...cambios })

describe('espacio de equipo en desarrollo, elemento por elemento', () => {
  it('un elemento con contenido pasa entre opcional y obligatorio', async () => {
    const e = await enDesarrolloConUnaMeta()
    const respuesta = await configurarEspacio(e.id, e.organizador.cookie, { metas: 'obligatorio' })
    expect(respuesta.status).toBe(200)
  })

  it('no se deshabilita un elemento con contenido, pero sí otro sin él', async () => {
    const e = await enDesarrolloConUnaMeta()

    const metas = await configurarEspacio(e.id, e.organizador.cookie, { metas: 'deshabilitado' })
    expect(metas.status).toBeGreaterThanOrEqual(400)
    expect(metas.body.mensaje).toBe('Metas ya tiene contenido: no puede deshabilitarse.')

    const avances = await configurarEspacio(e.id, e.organizador.cookie, {
      avances: 'deshabilitado',
    })
    expect(avances.status).toBe(200)
  })

  it('la actividad dice qué opciones ya no se pueden elegir, solo a quien ajusta funciones', async () => {
    const e = await enDesarrolloConUnaMeta()

    const organiza = await request(app)
      .get(`/api/actividades/${e.id}`)
      .set('Cookie', e.organizador.cookie)
    expect(organiza.body.actividad.opcionesBloqueadas).toEqual({
      'espacio_equipo:metas': { opciones: ['deshabilitado'], motivo: 'ya tiene contenido' },
    })

    const participa = await request(app)
      .get(`/api/actividades/${e.id}`)
      .set('Cookie', e.participantes[0].cookie)
    expect(participa.body.actividad.opcionesBloqueadas).toBeUndefined()
  })
})

describe('calendarios en desarrollo', () => {
  const generar = (id: string, cookie: string, elemento: string, periodicidad: string) =>
    request(app)
      .put(`/api/actividades/${id}/periodos`)
      .set('Cookie', cookie)
      .send({ elemento, periodicidad })

  it('se puede crear el primero de un elemento que no tenía', async () => {
    const e = await enDesarrolloConUnaMeta()
    const respuesta = await generar(e.id, e.organizador.cookie, 'recursos', 'mensual')
    expect(respuesta.status).toBe(200)
    expect(await prisma.periodoReporte.count({ where: { idActividad: e.id } })).toBeGreaterThan(0)
  })

  it('pero no regenerar uno que ya existe: perdería los ajustes', async () => {
    const e = await enDesarrolloConUnaMeta()
    await generar(e.id, e.organizador.cookie, 'recursos', 'mensual')
    const otraVez = await generar(e.id, e.organizador.cookie, 'recursos', 'semanal')
    expect(otraVez.status).toBe(409)
  })
})

describe('bitácora con enlace a un archivo', () => {
  async function conBitacoraDeEnlace() {
    const e = await enDesarrolloConUnaMeta()
    await prisma.configuracionFuncion.update({
      where: { idActividad_funcion: { idActividad: e.id, funcion: 'bitacora_individual' } },
      data: { estado: 'enlace' },
    })
    return e
  }
  const escribir = (id: string, cookie: string, cuerpo: Record<string, string>) =>
    request(app).post(`/api/actividades/${id}/bitacora`).set('Cookie', cookie).send(cuerpo)

  it('la entrada es el enlace al archivo, y así se lee', async () => {
    const e = await conBitacoraDeEnlace()
    const enlace = 'https://docs.example.com/mi-bitacora'

    const creada = await escribir(e.id, e.participantes[0].cookie, { enlace })
    expect(creada.status).toBe(201)

    const lista = await request(app)
      .get(`/api/actividades/${e.id}/bitacora`)
      .set('Cookie', e.participantes[0].cookie)
    expect(lista.body.entradas[0]).toMatchObject({ enlace })
  })

  it('rechaza un enlace incompleto y una entrada en otro formato', async () => {
    const e = await conBitacoraDeEnlace()

    const incompleto = await escribir(e.id, e.participantes[0].cookie, {
      enlace: 'docs.example.com',
    })
    expect(incompleto.status).toBe(400)
    expect(incompleto.body.detallePorCampo.enlace).toMatch(/https/)

    const libre = await escribir(e.id, e.participantes[0].cookie, { contenido: 'Hoy avancé.' })
    expect(libre.status).toBe(400)
    expect(libre.body.detallePorCampo.enlace).toMatch(/pega el enlace/)
  })

  it('cambiar de formato con entradas escritas se permite: cada una conserva el suyo', async () => {
    const e = await conBitacoraDeEnlace()
    await escribir(e.id, e.participantes[0].cookie, { enlace: 'https://docs.example.com/x' })

    const respuesta = await request(app)
      .put(`/api/actividades/${e.id}/configuracion/bitacora_individual`)
      .set('Cookie', e.organizador.cookie)
      .send({ estado: 'libre' })
    expect(respuesta.status).toBe(200)
  })
})

describe('reconocimientos de quien organiza', () => {
  it('cada participante viene con el nombre de su equipo, para agruparlos', async () => {
    const e = await enDesarrolloConUnaMeta()
    await prisma.actividad.update({
      where: { idActividad: e.id },
      data: { estado: 'cierre', fechaTermino: dia(-1), plazoCierreDias: 7 },
    })

    const respuesta = await request(app)
      .get(`/api/actividades/${e.id}/reconocimientos`)
      .set('Cookie', e.organizador.cookie)

    expect(respuesta.status).toBe(200)
    const equipos = respuesta.body.contexto.companeros.map((c: { equipo: string }) => c.equipo)
    expect(equipos.sort()).toEqual(['Alfa', 'Beta'])
  })
})
