import request, { type Response } from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../app.js'
import { prisma } from '../data/prisma.js'
import { asignarCurso } from '../services/formacion/actividad.service.js'

// Formación de una actividad (INT-01, incremento 7 de Formación).
const app = createApp()

const CORREOS = {
  admin: 'admin.formacion-actividad@ejemplo.com',
  olga: 'olga.formacion-actividad@ejemplo.com',
  coco: 'coco.formacion-actividad@ejemplo.com',
  ana: 'ana.formacion-actividad@ejemplo.com',
  beto: 'beto.formacion-actividad@ejemplo.com',
  ajena: 'ajena.formacion-actividad@ejemplo.com',
}

function datosDe(nombre: string, correo: string) {
  return {
    nombre,
    apellidoPaterno: 'Prueba',
    apellidoMaterno: 'Actividad',
    nivelEstudios: 'Licenciatura',
    institucionEducativa: 'UNAM',
    correo,
    contrasena: 'contrasena-larga',
  }
}

const DATOS_ACTIVIDAD = {
  nombre: 'Proyecto de ecosistemas',
  objetivo: 'Investigar el impacto humano en un ecosistema local.',
  informacionGeneral: 'Reporte escrito más presentación de 10 minutos.',
  fechaInicio: '2026-09-10',
  fechaTermino: '2026-11-01',
  fechaLimiteInscripcion: '2026-09-15',
  plazoCierreDias: 10,
  numeroEquiposEsperado: 4,
}

const FICHA = {
  resumen: 'Convierte una conversación en compromisos concretos.',
  objetivo: 'Redactar un acuerdo breve con compromisos observables.',
  area: 'organizacion',
  elementos: ['responsabilidades'],
  nivel: 'inicial',
  practicaFinal: 'Un acuerdo de equipo listo para usar.',
}

function extraerCookie(respuesta: Response): string {
  const cookies = respuesta.headers['set-cookie'] as unknown as string[] | undefined
  const cookie = cookies?.find((valor) => valor.startsWith('sesion='))
  if (!cookie) throw new Error('la respuesta no trae cookie de sesión')
  return cookie.split(';')[0]
}

interface Cuenta {
  id: string
  cookie: string
}

async function registrar(nombre: string, correo: string): Promise<Cuenta> {
  const respuesta = await request(app)
    .post('/api/usuarios')
    .send(datosDe(nombre, correo))
    .expect(201)
  return { id: respuesta.body.usuario.idUsuario as string, cookie: extraerCookie(respuesta) }
}

const cuentas = {} as Record<keyof typeof CORREOS, Cuenta>

function como(quien: Cuenta) {
  return {
    get: (ruta: string) => request(app).get(ruta).set('Cookie', quien.cookie),
    post: (ruta: string, cuerpo: object = {}) =>
      request(app).post(ruta).set('Cookie', quien.cookie).send(cuerpo),
    patch: (ruta: string, cuerpo: object) =>
      request(app).patch(ruta).set('Cookie', quien.cookie).send(cuerpo),
    delete: (ruta: string) => request(app).delete(ruta).set('Cookie', quien.cookie),
    put: (ruta: string) => request(app).put(ruta).set('Cookie', quien.cookie).send({}),
  }
}

async function limpiar() {
  await prisma.actividad.deleteMany({ where: { nombre: DATOS_ACTIVIDAD.nombre } })
  await prisma.revisionContenido.deleteMany()
  await prisma.constancia.deleteMany()
  await prisma.rutaFormativa.deleteMany()
  await prisma.inscripcionCurso.deleteMany()
  await prisma.curso.deleteMany()
  await prisma.recursoFormativo.deleteMany()
}

beforeAll(async () => {
  await limpiar()
  await prisma.usuario.deleteMany({ where: { correo: { in: Object.values(CORREOS) } } })
  for (const [clave, correo] of Object.entries(CORREOS)) {
    cuentas[clave as keyof typeof CORREOS] = await registrar(clave, correo)
  }
  await prisma.usuario.update({
    where: { idUsuario: cuentas.admin.id },
    data: { tipoCuenta: 'administrador' },
  })
})

beforeEach(limpiar)

afterAll(async () => {
  await prisma.$disconnect()
})

/** Un curso publicado con lo mínimo para publicarse. */
async function cursoPublicado(titulo: string): Promise<string> {
  const { body } = await como(cuentas.admin)
    .post('/api/admin/cursos', { ...FICHA, titulo })
    .expect(201)
  const idCurso = body.curso.idCurso as string
  for (const leccion of [
    { tipo: 'practica', titulo: 'Redacta', contenido: 'Instrucciones.', duracionMin: 10 },
    { tipo: 'reflexion', titulo: 'Piensa', contenido: '¿Qué cambiarás?', duracionMin: 5 },
  ]) {
    await como(cuentas.admin).post(`/api/admin/cursos/${idCurso}/lecciones`, leccion).expect(201)
  }
  await como(cuentas.admin)
    .patch(`/api/admin/cursos/${idCurso}`, { estatus: 'publicado' })
    .expect(200)
  return idCurso
}

interface ActividadDePrueba {
  id: string
  ruta: string
  membresias: { ana: string; beto: string }
}

/** Olga organiza; Coco co-organiza con los permisos que se le den; Ana y Beto
 * participan. */
async function actividad(permisosCoco: string[] = []): Promise<ActividadDePrueba> {
  const { body } = await como(cuentas.olga).post('/api/actividades', DATOS_ACTIVIDAD).expect(201)
  const id = body.actividad.id as string
  const coco = await prisma.membresia.create({
    data: { idActividad: id, idUsuario: cuentas.coco.id, rol: 'co_organizador' },
  })
  for (const permiso of permisosCoco) {
    await prisma.permisoCoorganizadorMembresia.create({
      data: { idMembresia: coco.idMembresia, permiso: permiso as never },
    })
  }
  const ana = await prisma.membresia.create({
    data: { idActividad: id, idUsuario: cuentas.ana.id, rol: 'participante' },
  })
  const beto = await prisma.membresia.create({
    data: { idActividad: id, idUsuario: cuentas.beto.id, rol: 'participante' },
  })
  return {
    id,
    ruta: `/api/actividades/${id}/formacion`,
    membresias: { ana: ana.idMembresia, beto: beto.idMembresia },
  }
}

async function terminarCurso(quien: Cuenta, idCurso: string, fecha = '2026-11-20T12:00:00.000Z') {
  await prisma.inscripcionCurso.create({
    data: { idUsuario: quien.id, idCurso, fechaFinalizacion: new Date(fecha) },
  })
}

describe('quién configura', () => {
  it('el organizador asigna, cambia y quita; la vista lo refleja', async () => {
    const a = await actividad()
    const idCurso = await cursoPublicado('Acuerdos claros')

    const asignada = await como(cuentas.olga).post(a.ruta, { idCurso, requerido: true }).expect(201)
    expect(asignada.body.vista).toBe('organiza')
    expect(asignada.body.puedeConfigurar).toBe(true)
    const [asignacion] = asignada.body.asignaciones
    expect(asignacion).toMatchObject({
      requerido: true,
      destinatario: null,
      curso: { idCurso, titulo: 'Acuerdos claros', disponible: true },
    })

    const sugerida = await como(cuentas.olga)
      .patch(`${a.ruta}/${asignacion.idAsignacion}`, { requerido: false })
      .expect(200)
    expect(sugerida.body.asignaciones[0].requerido).toBe(false)

    const quitada = await como(cuentas.olga)
      .delete(`${a.ruta}/${asignacion.idAsignacion}`)
      .expect(200)
    expect(quitada.body.asignaciones).toEqual([])
  })

  it('un participante no configura, ni un co-organizador sin configurar_actividad', async () => {
    const a = await actividad(['calificar_y_comentar'])
    const idCurso = await cursoPublicado('Acuerdos claros')

    const participante = await como(cuentas.ana).post(a.ruta, { idCurso, requerido: true })
    expect(participante.status).toBe(403)
    const coco = await como(cuentas.coco).post(a.ruta, { idCurso, requerido: true })
    expect(coco.status).toBe(403)
    expect((await como(cuentas.coco).get(a.ruta).expect(200)).body.puedeConfigurar).toBe(false)
  })

  it('un co-organizador con configurar_actividad sí configura', async () => {
    const a = await actividad(['configurar_actividad'])
    const idCurso = await cursoPublicado('Acuerdos claros')
    await como(cuentas.coco).post(a.ruta, { idCurso, requerido: false }).expect(201)
  })

  it('quien no es miembro no ve nada: 404, como el resto de la actividad', async () => {
    const a = await actividad()
    await como(cuentas.ajena).get(a.ruta).expect(404)
  })

  it('una actividad archivada ya no cambia su formación', async () => {
    const a = await actividad()
    const idCurso = await cursoPublicado('Acuerdos claros')
    await prisma.actividad.update({ where: { idActividad: a.id }, data: { estado: 'archivada' } })

    const respuesta = await como(cuentas.olga).post(a.ruta, { idCurso, requerido: true })
    expect(respuesta.status).toBe(409)
    expect((await como(cuentas.olga).get(a.ruta).expect(200)).body.puedeConfigurar).toBe(false)
  })
})

describe('qué se puede asignar', () => {
  it('solo cursos publicados', async () => {
    const a = await actividad()
    const { body } = await como(cuentas.admin)
      .post('/api/admin/cursos', { ...FICHA, titulo: 'Borrador' })
      .expect(201)
    const borrador = await como(cuentas.olga).post(a.ruta, {
      idCurso: body.curso.idCurso,
      requerido: true,
    })
    expect(borrador.status).toBe(404)
  })

  it('no repite un curso para el mismo destinatario y valida los datos', async () => {
    const a = await actividad()
    const idCurso = await cursoPublicado('Acuerdos claros')
    await como(cuentas.olga).post(a.ruta, { idCurso, requerido: true }).expect(201)

    const repetido = await como(cuentas.olga).post(a.ruta, { idCurso, requerido: false })
    expect(repetido.status).toBe(400)
    expect(repetido.body.detallePorCampo.idCurso).toMatch(/todo el grupo/)
    // Si ya es del grupo, tampoco se asigna a una persona.
    const aAna = await como(cuentas.olga).post(a.ruta, {
      idCurso,
      requerido: true,
      idMembresia: a.membresias.ana,
    })
    expect(aAna.status).toBe(400)

    expect((await como(cuentas.olga).post(a.ruta, { idCurso })).status).toBe(400)
    const ajena = await como(cuentas.olga).post(a.ruta, {
      idCurso,
      requerido: true,
      idMembresia: 'no-es-de-aqui',
    })
    expect(ajena.status).toBe(400)
  })

  it(`limita a 5 cursos para el grupo`, async () => {
    const a = await actividad()
    for (let i = 1; i <= 5; i++) {
      const idCurso = await cursoPublicado(`Curso ${i}`)
      await como(cuentas.olga).post(a.ruta, { idCurso, requerido: true }).expect(201)
    }
    const sexto = await cursoPublicado('Curso 6')
    const respuesta = await como(cuentas.olga).post(a.ruta, { idCurso: sexto, requerido: true })
    expect(respuesta.status).toBe(400)
    expect(respuesta.body.detallePorCampo.idCurso).toMatch(/como máximo 5/)
  })

  it('asignar al grupo un curso que alguien tenía en lo individual no lo duplica', async () => {
    const a = await actividad()
    const idCurso = await cursoPublicado('Acuerdos claros')
    await como(cuentas.olga)
      .post(a.ruta, { idCurso, requerido: false, idMembresia: a.membresias.ana })
      .expect(201)
    const { body } = await como(cuentas.olga).post(a.ruta, { idCurso, requerido: true }).expect(201)
    expect(body.asignaciones).toHaveLength(1)
    expect(body.asignaciones[0]).toMatchObject({ destinatario: null, requerido: true })
  })

  // Sin el candado por actividad, varias asignaciones leen "no está" a la vez
  // y todas insertan. Se llama al servicio directo, sin HTTP, para que todas
  // arranquen a la vez.
  it('asignaciones simultáneas del mismo curso no lo repiten', async () => {
    const a = await actividad()
    const idCurso = await cursoPublicado('Acuerdos claros')
    const membresia = await prisma.membresia.findFirstOrThrow({
      where: { idActividad: a.id, idUsuario: cuentas.olga.id },
      include: { permisos: true },
    })
    const ctx = { idActividad: a.id, estado: 'inscripcion' as const, membresia }
    // Con el pool ya abierto, las ocho arrancan juntas; si no, la primera
    // termina mientras las demás todavía abren su conexión.
    await Promise.all(
      Array.from({ length: 8 }, () => prisma.$transaction((tx) => tx.$queryRaw`SELECT 1`)),
    )
    const resultados = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        asignarCurso(ctx, { idCurso, requerido: true, idMembresia: a.membresias.ana }),
      ),
    )
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(await prisma.cursoDeActividad.count({ where: { idActividad: a.id } })).toBe(1)
  })

  // La petición leyó la actividad en inscripción y espera su turno mientras
  // otra transacción la archiva. Sin releer la fase bajo el bloqueo, la
  // asignación entraba con la fase vieja, ya archivada la actividad.
  it('una asignación que esperaba mientras se archivaba la actividad no entra', async () => {
    const a = await actividad()
    const idCurso = await cursoPublicado('Acuerdos claros')
    const membresia = await prisma.membresia.findFirstOrThrow({
      where: { idActividad: a.id, idUsuario: cuentas.olga.id },
      include: { permisos: true },
    })
    const ctx = { idActividad: a.id, estado: 'inscripcion' as const, membresia }
    await Promise.all(
      Array.from({ length: 4 }, () => prisma.$transaction((tx) => tx.$queryRaw`SELECT 1`)),
    )

    let soltar!: () => void
    const suelta = new Promise<void>((r) => (soltar = r))
    let bloqueada!: () => void
    const yaBloqueada = new Promise<void>((r) => (bloqueada = r))
    const archivo = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM actividades WHERE id_actividad = ${a.id} FOR UPDATE`
        await tx.actividad.update({ where: { idActividad: a.id }, data: { estado: 'archivada' } })
        bloqueada()
        await suelta
      },
      { timeout: 20_000 },
    )
    await yaBloqueada

    const asignacion = asignarCurso(ctx, { idCurso, requerido: true, idMembresia: null }).then(
      () => 'entró',
      (error: Error) => error.message,
    )
    await new Promise((r) => setTimeout(r, 500))
    soltar()
    await archivo

    expect(await asignacion).toBe('Una actividad archivada ya no cambia su formación.')
    expect(await prisma.cursoDeActividad.count({ where: { idActividad: a.id } })).toBe(0)
  }, 30_000)
})

describe('qué ve cada quien', () => {
  it('quien participa ve los del grupo y los suyos, con su estado; no los de otros', async () => {
    const a = await actividad()
    const delGrupo = await cursoPublicado('Del grupo')
    const deAna = await cursoPublicado('Solo para Ana')
    const deBeto = await cursoPublicado('Solo para Beto')
    await como(cuentas.olga).post(a.ruta, { idCurso: delGrupo, requerido: true }).expect(201)
    await como(cuentas.olga)
      .post(a.ruta, { idCurso: deAna, requerido: false, idMembresia: a.membresias.ana })
      .expect(201)
    await como(cuentas.olga)
      .post(a.ruta, { idCurso: deBeto, requerido: true, idMembresia: a.membresias.beto })
      .expect(201)
    await terminarCurso(cuentas.ana, delGrupo)
    await prisma.inscripcionCurso.create({ data: { idUsuario: cuentas.ana.id, idCurso: deAna } })

    const { body } = await como(cuentas.ana).get(a.ruta).expect(200)
    expect(body.vista).toBe('participa')
    expect(body.puedeConfigurar).toBe(false)
    expect(body.participantes).toBeUndefined()
    expect(
      body.asignaciones.map((x: { curso: { titulo: string }; miEstado: string }) => [
        x.curso.titulo,
        x.miEstado,
      ]),
    ).toEqual([
      ['Del grupo', 'terminado'],
      ['Solo para Ana', 'en_curso'],
    ])
    // Nada del avance de otras personas.
    expect(JSON.stringify(body)).not.toMatch(/avance|Beto/)
  })

  it('quien organiza ve, por curso, quién lo terminó y cuándo; nada más', async () => {
    const a = await actividad()
    const delGrupo = await cursoPublicado('Del grupo')
    const deBeto = await cursoPublicado('Solo para Beto')
    await como(cuentas.olga).post(a.ruta, { idCurso: delGrupo, requerido: true }).expect(201)
    await como(cuentas.olga)
      .post(a.ruta, { idCurso: deBeto, requerido: true, idMembresia: a.membresias.beto })
      .expect(201)
    await terminarCurso(cuentas.ana, delGrupo, '2026-11-20T12:00:00.000Z')

    const { body } = await como(cuentas.olga).get(a.ruta).expect(200)
    expect(body.participantes.map((p: { nombre: string }) => p.nombre)).toEqual([
      'ana Prueba',
      'beto Prueba',
    ])
    const [grupo, individual] = body.asignaciones
    expect(grupo.avance).toEqual([
      {
        idMembresia: a.membresias.ana,
        nombre: 'ana Prueba',
        fechaFinalizacion: '2026-11-20T12:00:00.000Z',
      },
      { idMembresia: a.membresias.beto, nombre: 'beto Prueba', fechaFinalizacion: null },
    ])
    expect(individual.destinatario).toEqual({
      idMembresia: a.membresias.beto,
      nombre: 'beto Prueba',
    })
    expect(individual.avance).toEqual([
      { idMembresia: a.membresias.beto, nombre: 'beto Prueba', fechaFinalizacion: null },
    ])
    expect(JSON.stringify(body)).not.toMatch(/porcentaje|miEstado|completadas/)
  })

  it('un curso retirado sigue en la lista, marcado como no disponible', async () => {
    const a = await actividad()
    const idCurso = await cursoPublicado('Acuerdos claros')
    await como(cuentas.olga).post(a.ruta, { idCurso, requerido: true }).expect(201)
    await como(cuentas.admin)
      .patch(`/api/admin/cursos/${idCurso}`, { estatus: 'retirado' })
      .expect(200)

    const { body } = await como(cuentas.ana).get(a.ruta).expect(200)
    expect(body.asignaciones[0].curso.disponible).toBe(false)
  })

  it('quitar una asignación no borra el progreso de nadie en el curso', async () => {
    const a = await actividad()
    const idCurso = await cursoPublicado('Acuerdos claros')
    const { body } = await como(cuentas.olga).post(a.ruta, { idCurso, requerido: true }).expect(201)
    await terminarCurso(cuentas.ana, idCurso)
    await como(cuentas.olga).delete(`${a.ruta}/${body.asignaciones[0].idAsignacion}`).expect(200)
    expect(await prisma.inscripcionCurso.count({ where: { idUsuario: cuentas.ana.id } })).toBe(1)
  })

  it('una asignación de otra actividad no se toca: 404', async () => {
    const a = await actividad()
    const otra = await actividad()
    const idCurso = await cursoPublicado('Acuerdos claros')
    const { body } = await como(cuentas.olga)
      .post(otra.ruta, { idCurso, requerido: true })
      .expect(201)
    await como(cuentas.olga).delete(`${a.ruta}/${body.asignaciones[0].idAsignacion}`).expect(404)
  })
})

describe('Mi formación: los cursos de mis actividades', () => {
  it('junta los del grupo y los propios de cada actividad donde participa, primero los requeridos', async () => {
    const a = await actividad()
    const b = await actividad()
    const acuerdos = await cursoPublicado('Acuerdos claros')
    const reuniones = await cursoPublicado('Reuniones breves')
    const retros = await cursoPublicado('Retrospectivas')
    await como(cuentas.olga).post(a.ruta, { idCurso: acuerdos, requerido: false }).expect(201)
    await como(cuentas.olga)
      .post(b.ruta, { idCurso: reuniones, requerido: true, idMembresia: b.membresias.ana })
      .expect(201)
    // De Beto: Ana no lo ve.
    await como(cuentas.olga)
      .post(a.ruta, { idCurso: retros, requerido: true, idMembresia: a.membresias.beto })
      .expect(201)
    await terminarCurso(cuentas.ana, acuerdos)

    const { body } = await como(cuentas.ana).get('/api/me/formacion/actividades').expect(200)

    expect(
      body.cursos.map((c: { curso: { titulo: string }; requerido: boolean; miEstado: string }) => [
        c.curso.titulo,
        c.requerido,
        c.miEstado,
      ]),
    ).toEqual([
      ['Reuniones breves', true, 'sin_empezar'],
      ['Acuerdos claros', false, 'terminado'],
    ])
    expect(body.cursos[0].actividad).toEqual({
      idActividad: b.id,
      nombre: DATOS_ACTIVIDAD.nombre,
    })
  })

  it('no cuenta las actividades archivadas ni las que organiza', async () => {
    const a = await actividad()
    const acuerdos = await cursoPublicado('Acuerdos claros')
    await como(cuentas.olga).post(a.ruta, { idCurso: acuerdos, requerido: true }).expect(201)

    const deOlga = await como(cuentas.olga).get('/api/me/formacion/actividades').expect(200)
    expect(deOlga.body.cursos).toEqual([])

    await prisma.actividad.update({ where: { idActividad: a.id }, data: { estado: 'archivada' } })
    const deAna = await como(cuentas.ana).get('/api/me/formacion/actividades').expect(200)
    expect(deAna.body.cursos).toEqual([])
  })

  it('exige sesión', async () => {
    await request(app).get('/api/me/formacion/actividades').expect(401)
  })
})

describe('cursos nuevos: el punto del menú', () => {
  type Asignada = { curso: { titulo: string }; nuevo: boolean }
  const nuevos = (body: { asignaciones: Asignada[] }) =>
    body.asignaciones.filter((a) => a.nuevo).map((a) => a.curso.titulo)

  it('lo asignado después de la última vista es nuevo, requerido o sugerido; ver lo apaga', async () => {
    const a = await actividad()
    const acuerdos = await cursoPublicado('Acuerdos claros')
    const reuniones = await cursoPublicado('Reuniones breves')
    const retros = await cursoPublicado('Retrospectivas')
    await como(cuentas.olga).post(a.ruta, { idCurso: acuerdos, requerido: true }).expect(201)
    await como(cuentas.olga)
      .post(a.ruta, { idCurso: reuniones, requerido: false, idMembresia: a.membresias.ana })
      .expect(201)

    // Sin haber entrado nunca, todo es nuevo.
    const antes = await como(cuentas.ana).get(a.ruta).expect(200)
    expect(antes.body.sinVer).toBe(2)
    expect(nuevos(antes.body)).toEqual(['Acuerdos claros', 'Reuniones breves'])

    await como(cuentas.ana).put(`${a.ruta}/vista`).expect(204)
    const vista = await como(cuentas.ana).get(a.ruta).expect(200)
    expect(vista.body.sinVer).toBe(0)
    expect(nuevos(vista.body)).toEqual([])

    // Cambiar de requerido a sugerido no es nuevo; asignar otro sí.
    await como(cuentas.olga)
      .patch(`${a.ruta}/${vista.body.asignaciones[0].idAsignacion}`, { requerido: false })
      .expect(200)
    await como(cuentas.olga).post(a.ruta, { idCurso: retros, requerido: false }).expect(201)
    const despues = await como(cuentas.ana).get(a.ruta).expect(200)
    expect(despues.body.sinVer).toBe(1)
    expect(nuevos(despues.body)).toEqual(['Retrospectivas'])

    // Lo de Ana no cuenta para Beto ni al revés: Beto no ha visto nada.
    const deBeto = await como(cuentas.beto).get(a.ruta).expect(200)
    expect(deBeto.body.sinVer).toBe(2)
  })

  it('quien organiza no tiene punto ni guarda vista', async () => {
    const a = await actividad()
    const acuerdos = await cursoPublicado('Acuerdos claros')
    await como(cuentas.olga).post(a.ruta, { idCurso: acuerdos, requerido: true }).expect(201)

    const { body } = await como(cuentas.olga).get(a.ruta).expect(200)
    expect(body).not.toHaveProperty('sinVer')
    await como(cuentas.olga).put(`${a.ruta}/vista`).expect(204)
    expect(await prisma.vistaFormacionActividad.count()).toBe(0)
  })

  it('quien no es miembro no marca nada: 404', async () => {
    const a = await actividad()
    await como(cuentas.ajena).put(`${a.ruta}/vista`).expect(404)
  })
})
