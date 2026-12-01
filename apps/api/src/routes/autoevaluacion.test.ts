import request, { type Response } from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../app.js'
import { prisma } from '../data/prisma.js'

// Lección de autoevaluación (incremento 7 de Formación).
const app = createApp()

function datosDe(nombre: string, correo: string) {
  return {
    nombre,
    apellidoPaterno: 'Prueba',
    apellidoMaterno: 'Autoevaluación',
    nivelEstudios: 'Licenciatura',
    institucionEducativa: 'UNAM',
    correo,
    contrasena: 'contrasena-larga',
  }
}

const CORREOS = {
  admin: 'admin.autoevaluacion@ejemplo.com',
  ana: 'ana.autoevaluacion@ejemplo.com',
}

const FICHA = {
  titulo: 'Acuerdos y responsabilidades claras',
  resumen: 'Convierte una conversación en compromisos concretos.',
  objetivo: 'Redactar un acuerdo breve con compromisos observables.',
  area: 'organizacion',
  elementos: ['responsabilidades'],
  nivel: 'inicial',
  practicaFinal: 'Un acuerdo de equipo listo para usar.',
}

const PRACTICA = {
  tipo: 'practica',
  titulo: 'Redacta tu acuerdo',
  contenido: 'Usa la plantilla para escribir tres compromisos.',
  duracionMin: 10,
}

const REFLEXION = {
  tipo: 'reflexion',
  titulo: '¿Qué cambiarás?',
  contenido: '¿Qué harás distinto en tu siguiente reunión?',
  duracionMin: 5,
}

/** Dos preguntas: la correcta es la opción 1 en la primera y la 0 en la
 * segunda. Con 50 % de mínimo, una bien basta para aprobar; con el de 70 %
 * que se usa aquí, hacen falta las dos. */
const CUESTIONARIO = {
  minimoAprobatorio: 70,
  preguntas: [
    {
      enunciado: '¿Qué hace observable un compromiso?',
      opciones: [
        {
          texto: 'Que todos estén de acuerdo',
          correcta: false,
          retroalimentacion: 'Ayuda, pero no basta.',
        },
        { texto: 'Quién, qué y para cuándo', correcta: true, retroalimentacion: 'Exacto.' },
      ],
    },
    {
      enunciado: '¿Dónde se anota un acuerdo?',
      opciones: [
        { texto: 'En un lugar que todos vean', correcta: true, retroalimentacion: 'Sí.' },
        {
          texto: 'En la memoria de quien coordina',
          correcta: false,
          retroalimentacion: 'Se olvida.',
        },
        {
          texto: 'En ningún lado',
          correcta: false,
          retroalimentacion: 'Sin registro no hay acuerdo.',
        },
      ],
    },
  ],
}

const AUTOEVALUACION = {
  tipo: 'autoevaluacion',
  titulo: 'Comprueba lo aprendido',
  contenido: 'Responde con calma; puedes intentarlo las veces que quieras.',
  duracionMin: 5,
  cuestionario: CUESTIONARIO,
}

function extraerCookie(respuesta: Response): string {
  const cookies = respuesta.headers['set-cookie'] as unknown as string[] | undefined
  const cookie = cookies?.find((valor) => valor.startsWith('sesion='))
  if (!cookie) throw new Error('la respuesta no trae cookie de sesión')
  return cookie.split(';')[0]
}

async function registrar(nombre: string, correo: string) {
  const respuesta = await request(app)
    .post('/api/usuarios')
    .send(datosDe(nombre, correo))
    .expect(201)
  return { id: respuesta.body.usuario.idUsuario as string, cookie: extraerCookie(respuesta) }
}

let admin: { id: string; cookie: string }
let ana: { id: string; cookie: string }

async function limpiar() {
  // Orden de CONVENTIONS: las constancias y revisiones no tienen llave hacia
  // cursos ni rutas; las inscripciones (RESTRICT) van antes que los cursos.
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
  admin = await registrar('Grace', CORREOS.admin)
  ana = await registrar('Ana', CORREOS.ana)
  await prisma.usuario.update({
    where: { idUsuario: admin.id },
    data: { tipoCuenta: 'administrador' },
  })
})

beforeEach(limpiar)

afterAll(async () => {
  await prisma.$disconnect()
})

function como(quien: { cookie: string }) {
  return {
    get: (ruta: string) => request(app).get(ruta).set('Cookie', quien.cookie),
    post: (ruta: string, cuerpo: object = {}) =>
      request(app).post(ruta).set('Cookie', quien.cookie).send(cuerpo),
    put: (ruta: string, cuerpo: object = {}) =>
      request(app).put(ruta).set('Cookie', quien.cookie).send(cuerpo),
    patch: (ruta: string, cuerpo: object) =>
      request(app).patch(ruta).set('Cookie', quien.cookie).send(cuerpo),
  }
}

interface CursoDePrueba {
  idCurso: string
  /** En orden: práctica, reflexión, autoevaluación. */
  lecciones: [string, string, string]
}

async function cursoConAutoevaluacion(publicar = true): Promise<CursoDePrueba> {
  const { body } = await como(admin).post('/api/admin/cursos', FICHA).expect(201)
  const idCurso = body.curso.idCurso as string
  for (const leccion of [PRACTICA, REFLEXION, AUTOEVALUACION]) {
    await como(admin).post(`/api/admin/cursos/${idCurso}/lecciones`, leccion).expect(201)
  }
  const curso = publicar
    ? await como(admin).patch(`/api/admin/cursos/${idCurso}`, { estatus: 'publicado' }).expect(200)
    : await como(admin).get(`/api/admin/cursos/${idCurso}`).expect(200)
  const ids = curso.body.curso.lecciones.map((l: { idLeccion: string }) => l.idLeccion)
  return { idCurso, lecciones: ids as [string, string, string] }
}

function responder(c: CursoDePrueba, respuestas: unknown) {
  return como(ana).post(`/api/cursos/${c.idCurso}/lecciones/${c.lecciones[2]}/autoevaluacion`, {
    respuestas,
  })
}

async function miProgreso(idCurso: string) {
  const { body } = await como(ana).get(`/api/me/cursos/${idCurso}`).expect(200)
  return body.progreso
}

describe('armar una autoevaluación', () => {
  it('el administrador la guarda y la ve completa, con la opción correcta', async () => {
    const c = await cursoConAutoevaluacion(false)
    const { body } = await como(admin).get(`/api/admin/cursos/${c.idCurso}`).expect(200)
    const leccion = body.curso.lecciones[2]
    expect(leccion.tipo).toBe('autoevaluacion')
    expect(leccion.cuestionario).toEqual(CUESTIONARIO)
  })

  it('rechaza cuestionarios mal formados, con el error en su campo', async () => {
    const { body } = await como(admin).post('/api/admin/cursos', FICHA).expect(201)
    const ruta = `/api/admin/cursos/${body.curso.idCurso}/lecciones`
    const pregunta = CUESTIONARIO.preguntas[0]

    const sinPreguntas = await como(admin).post(ruta, { ...AUTOEVALUACION, cuestionario: null })
    expect(sinPreguntas.status).toBe(400)
    expect(sinPreguntas.body.detallePorCampo.cuestionario).toBeDefined()

    const dosCorrectas = await como(admin).post(ruta, {
      ...AUTOEVALUACION,
      cuestionario: {
        preguntas: [
          { ...pregunta, opciones: pregunta.opciones.map((o) => ({ ...o, correcta: true })) },
        ],
      },
    })
    expect(dosCorrectas.status).toBe(400)
    expect(dosCorrectas.body.detallePorCampo['cuestionario.preguntas.0.correcta']).toBeDefined()

    const unaOpcion = await como(admin).post(ruta, {
      ...AUTOEVALUACION,
      cuestionario: { preguntas: [{ ...pregunta, opciones: [pregunta.opciones[1]] }] },
    })
    expect(unaOpcion.body.detallePorCampo['cuestionario.preguntas.0.opciones']).toBeDefined()

    const minimoBajo = await como(admin).post(ruta, {
      ...AUTOEVALUACION,
      cuestionario: { ...CUESTIONARIO, minimoAprobatorio: 40 },
    })
    expect(minimoBajo.body.detallePorCampo['cuestionario.minimoAprobatorio']).toBeDefined()
  })

  it('sin mínimo usa el 70 % por omisión', async () => {
    const { body } = await como(admin).post('/api/admin/cursos', FICHA).expect(201)
    const respuesta = await como(admin)
      .post(`/api/admin/cursos/${body.curso.idCurso}/lecciones`, {
        ...AUTOEVALUACION,
        cuestionario: { preguntas: CUESTIONARIO.preguntas },
      })
      .expect(201)
    expect(respuesta.body.curso.lecciones[0].cuestionario.minimoAprobatorio).toBe(70)
  })

  it('cambiar a otro tipo de lección descarta el cuestionario', async () => {
    const c = await cursoConAutoevaluacion(false)
    const { body } = await como(admin)
      .patch(`/api/admin/cursos/${c.idCurso}/lecciones/${c.lecciones[2]}`, {
        tipo: 'lectura',
        contenido: 'Ahora es una lectura.',
      })
      .expect(200)
    expect(body.curso.lecciones[2].cuestionario).toBeNull()
  })
})

describe('convertir una lección marcada en autoevaluación', () => {
  it('borra la marca de quien no terminó el curso y conserva el avance de quien ya lo terminó', async () => {
    const c = await cursoConAutoevaluacion()
    // Una lectura extra, que se marca a mano; es la que se convierte.
    const conLectura = await como(admin)
      .post(`/api/admin/cursos/${c.idCurso}/lecciones`, {
        tipo: 'lectura',
        titulo: 'Para leer',
        contenido: 'Un texto breve.',
        duracionMin: 5,
      })
      .expect(201)
    const lectura = conLectura.body.curso.lecciones.at(-1).idLeccion as string
    // Grace termina el curso completo; Ana solo marca la lectura.
    for (const idLeccion of [c.lecciones[0], c.lecciones[1], lectura]) {
      await como(admin)
        .put(`/api/cursos/${c.idCurso}/lecciones/${idLeccion}/completada`)
        .expect(200)
    }
    await como(admin)
      .post(`/api/cursos/${c.idCurso}/lecciones/${c.lecciones[2]}/autoevaluacion`, {
        respuestas: [1, 0],
      })
      .expect(200)
    await como(ana).put(`/api/cursos/${c.idCurso}/lecciones/${lectura}/completada`).expect(200)

    await como(admin)
      .patch(`/api/admin/cursos/${c.idCurso}/lecciones/${lectura}`, {
        tipo: 'autoevaluacion',
        cuestionario: CUESTIONARIO,
      })
      .expect(200)

    // Ana ya no la tiene hecha: para terminar tendrá que aprobarla.
    expect((await miProgreso(c.idCurso)).leccionesCompletadas).not.toContain(lectura)
    for (const idLeccion of c.lecciones.slice(0, 2)) {
      await como(ana).put(`/api/cursos/${c.idCurso}/lecciones/${idLeccion}/completada`).expect(200)
    }
    await responder(c, [1, 0]).expect(200)
    expect((await miProgreso(c.idCurso)).fechaFinalizacion).toBeNull()
    expect(await prisma.constancia.count({ where: { idUsuario: ana.id } })).toBe(0)

    // Grace ya había terminado: su avance y su constancia se quedan.
    const deGrace = await como(admin).get(`/api/me/cursos/${c.idCurso}`).expect(200)
    expect(deGrace.body.progreso.leccionesCompletadas).toContain(lectura)
    expect(deGrace.body.progreso.fechaFinalizacion).not.toBeNull()
  })
})

describe('responder una autoevaluación', () => {
  it('lo público trae las preguntas, pero nunca cuál es la correcta', async () => {
    const c = await cursoConAutoevaluacion()
    const { body } = await request(app)
      .get(`/api/cursos/${c.idCurso}/lecciones/${c.lecciones[2]}`)
      .expect(200)
    expect(body.leccion.cuestionario).toEqual({
      minimoAprobatorio: 70,
      preguntas: CUESTIONARIO.preguntas.map((p) => ({
        enunciado: p.enunciado,
        opciones: p.opciones.map((o) => ({ texto: o.texto })),
      })),
    })
    expect(JSON.stringify(body)).not.toMatch(/correcta|retroalimentacion/)

    // Ni en el índice del curso.
    const curso = await request(app).get(`/api/cursos/${c.idCurso}`).expect(200)
    expect(JSON.stringify(curso.body)).not.toMatch(/cuestionario|correcta/)
  })

  it('sin aprobar: dice qué falló con su retroalimentación, sin revelar la correcta', async () => {
    const c = await cursoConAutoevaluacion()
    const { body } = await responder(c, [1, 1]).expect(200)
    expect(body).toMatchObject({
      aciertos: 1,
      total: 2,
      porcentaje: 50,
      minimoAprobatorio: 70,
      aprobada: false,
      cursoCompletadoAhora: false,
    })
    expect(body.preguntas).toEqual([
      { correcta: true, retroalimentacion: 'Exacto.', indiceCorrecto: null },
      { correcta: false, retroalimentacion: 'Se olvida.', indiceCorrecto: null },
    ])
    const progreso = await miProgreso(c.idCurso)
    expect(progreso.leccionesCompletadas).not.toContain(c.lecciones[2])
    expect(progreso.autoevaluaciones).toEqual([
      { idLeccion: c.lecciones[2], intentos: 1, mejorPorcentaje: 50, aprobada: false },
    ])
  })

  it('no se marca a mano: se completa al aprobarla', async () => {
    const c = await cursoConAutoevaluacion()
    const marcar = await como(ana).put(
      `/api/cursos/${c.idCurso}/lecciones/${c.lecciones[2]}/completada`,
    )
    expect(marcar.status).toBe(400)
    expect(marcar.body.detallePorCampo.completada).toBeDefined()
    expect((await miProgreso(c.idCurso)).leccionesCompletadas).toEqual([])
  })

  it('aprobar completa la lección y, si era lo último, termina el curso con su constancia', async () => {
    const c = await cursoConAutoevaluacion()
    for (const idLeccion of c.lecciones.slice(0, 2)) {
      await como(ana).put(`/api/cursos/${c.idCurso}/lecciones/${idLeccion}/completada`).expect(200)
    }
    const { body } = await responder(c, [1, 0]).expect(200)
    expect(body).toMatchObject({ porcentaje: 100, aprobada: true, cursoCompletadoAhora: true })
    // Al aprobar ya se dice cuál era la correcta.
    expect(body.preguntas.map((p: { indiceCorrecto: number }) => p.indiceCorrecto)).toEqual([1, 0])
    expect(body.constanciasNuevas).toHaveLength(1)
    expect(body.progreso.fechaFinalizacion).not.toBeNull()
    expect(body.progreso.leccionesCompletadas).toContain(c.lecciones[2])
  })

  it('un intento peor después de aprobar no quita la aprobación ni el mejor resultado', async () => {
    const c = await cursoConAutoevaluacion()
    await responder(c, [1, 0]).expect(200)
    const { body } = await responder(c, [0, 1]).expect(200)
    expect(body.aprobada).toBe(false)
    const progreso = await miProgreso(c.idCurso)
    expect(progreso.leccionesCompletadas).toContain(c.lecciones[2])
    expect(progreso.autoevaluaciones[0]).toEqual({
      idLeccion: c.lecciones[2],
      intentos: 2,
      mejorPorcentaje: 100,
      aprobada: true,
    })
  })

  it('valida las respuestas y que la lección sea una autoevaluación', async () => {
    const c = await cursoConAutoevaluacion()
    expect((await responder(c, [1])).status).toBe(400)
    expect((await responder(c, [1, 3])).status).toBe(400)
    expect((await responder(c, 'todo bien')).status).toBe(400)
    const otra = await como(ana).post(
      `/api/cursos/${c.idCurso}/lecciones/${c.lecciones[0]}/autoevaluacion`,
      { respuestas: [0] },
    )
    expect(otra.status).toBe(400)
    // Nada de eso cuenta como intento.
    expect((await miProgreso(c.idCurso)).autoevaluaciones).toEqual([])
  })

  it('exige sesión', async () => {
    const c = await cursoConAutoevaluacion()
    await request(app)
      .post(`/api/cursos/${c.idCurso}/lecciones/${c.lecciones[2]}/autoevaluacion`)
      .send({ respuestas: [1, 0] })
      .expect(401)
  })

  // Corren con la inscripción bloqueada: dos intentos a la vez se forman y
  // los dos cuentan.
  it('dos intentos simultáneos cuentan los dos', async () => {
    const c = await cursoConAutoevaluacion()
    await responder(c, [0, 0]).expect(200)
    await Promise.all([responder(c, [1, 1]), responder(c, [0, 1])])
    expect((await miProgreso(c.idCurso)).autoevaluaciones[0].intentos).toBe(3)
  })
})

describe('publicar con una autoevaluación', () => {
  it('pide título, duración y preguntas, pero no instrucciones', async () => {
    const { body } = await como(admin).post('/api/admin/cursos', FICHA).expect(201)
    const idCurso = body.curso.idCurso as string
    for (const leccion of [PRACTICA, REFLEXION]) {
      await como(admin).post(`/api/admin/cursos/${idCurso}/lecciones`, leccion).expect(201)
    }
    const conAuto = await como(admin)
      .post(`/api/admin/cursos/${idCurso}/lecciones`, {
        ...AUTOEVALUACION,
        contenido: '',
        duracionMin: null,
      })
      .expect(201)
    const idAuto = conAuto.body.curso.lecciones[2].idLeccion as string

    const sinDuracion = await como(admin).patch(`/api/admin/cursos/${idCurso}`, {
      estatus: 'publicado',
    })
    expect(sinDuracion.status).toBe(400)
    expect(sinDuracion.body.detallePorCampo[`lecciones.${idAuto}`]).toMatch(/autoevaluación/)

    await como(admin)
      .patch(`/api/admin/cursos/${idCurso}/lecciones/${idAuto}`, { duracionMin: 5 })
      .expect(200)
    await como(admin).patch(`/api/admin/cursos/${idCurso}`, { estatus: 'publicado' }).expect(200)
  })
})
