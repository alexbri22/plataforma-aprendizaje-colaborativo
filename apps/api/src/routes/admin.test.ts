import request, { type Response } from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../app.js'
import { prisma } from '../data/prisma.js'

const app = createApp()

const DATOS_ADMIN = {
  nombre: 'Grace',
  apellidoPaterno: 'Hopper',
  apellidoMaterno: 'Murray',
  nivelEstudios: 'Posgrado',
  institucionEducativa: 'Yale',
  correo: 'grace@ejemplo.com',
  contrasena: 'contrasena-admin-larga',
}

const DATOS_USUARIO = {
  nombre: 'Ada',
  apellidoPaterno: 'Lovelace',
  apellidoMaterno: 'Byron',
  nivelEstudios: 'Licenciatura',
  institucionEducativa: 'UNAM',
  correo: 'ada@ejemplo.com',
  contrasena: 'contrasena-larga',
}

function extraerCookie(respuesta: Response): string {
  const cookies = respuesta.headers['set-cookie'] as unknown as string[] | undefined
  const cookie = cookies?.find((valor) => valor.startsWith('sesion='))
  if (!cookie) throw new Error('la respuesta no trae cookie de sesión')
  return cookie.split(';')[0]
}

// Registra una cuenta y devuelve su id y su cookie de sesión.
async function registrar(datos: typeof DATOS_USUARIO): Promise<{ id: string; cookie: string }> {
  const respuesta = await request(app).post('/api/usuarios').send(datos).expect(201)
  return { id: respuesta.body.usuario.idUsuario, cookie: extraerCookie(respuesta) }
}

// La sesión resuelve el tipo de cuenta en vivo en cada petición
// (obtenerActorPorSesion lee el usuario), así que promover la cuenta basta:
// la misma cookie pasa a resolver a un actor administrador sin re-login.
async function registrarAdministrador(): Promise<{ id: string; cookie: string }> {
  const admin = await registrar(DATOS_ADMIN)
  await prisma.usuario.update({
    where: { idUsuario: admin.id },
    data: { tipoCuenta: 'administrador' },
  })
  return admin
}

beforeEach(async () => {
  await prisma.sesion.deleteMany()
  await prisma.usuario.deleteMany()
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe('GET /api/admin/usuarios', () => {
  it('responde 401 sin sesión', async () => {
    const respuesta = await request(app).get('/api/admin/usuarios')
    expect(respuesta.status).toBe(401)
    expect(respuesta.body.codigo).toBe('sin_sesion')
  })

  it('responde 403 a una cuenta de usuario', async () => {
    const usuario = await registrar(DATOS_USUARIO)
    const respuesta = await request(app).get('/api/admin/usuarios').set('Cookie', usuario.cookie)
    expect(respuesta.status).toBe(403)
    expect(respuesta.body.codigo).toBe('no_autorizado')
  })

  it('devuelve las cuentas con su estado y sin la contraseña a un administrador', async () => {
    await registrar(DATOS_USUARIO)
    const admin = await registrarAdministrador()

    const respuesta = await request(app).get('/api/admin/usuarios').set('Cookie', admin.cookie)

    expect(respuesta.status).toBe(200)
    expect(respuesta.body.usuarios).toHaveLength(2)

    const cuentaAda = respuesta.body.usuarios.find(
      (u: { correo: string }) => u.correo === DATOS_USUARIO.correo,
    )
    expect(cuentaAda).toMatchObject({
      correo: DATOS_USUARIO.correo,
      tipoCuenta: 'usuario',
      estadoCuenta: 'activa',
    })
    expect(cuentaAda.contrasena).toBeUndefined()
  })
})

describe('GET /api/admin/usuarios: páginas y filtros', () => {
  // 25 cuentas creadas directo en la base, con fechas de registro distintas
  // para que el orden (de la más reciente a la más antigua) sea predecible.
  async function sembrarCuentas() {
    const base = Date.UTC(2026, 0, 1)
    await prisma.usuario.createMany({
      data: Array.from({ length: 25 }, (_, i) => ({
        nombre: `Persona${String(i).padStart(2, '0')}`,
        apellidoPaterno: i === 7 ? 'Turing' : 'Pérez',
        apellidoMaterno: 'López',
        nivelEstudios: 'licenciatura' as const,
        institucionEducativa: 'UNAM',
        correo: `persona${i}@ejemplo.com`,
        contrasena: 'x',
        estadoCuenta: i % 5 === 0 ? ('desactivada' as const) : ('activa' as const),
        fechaRegistro: new Date(base + i * 60_000),
      })),
    })
  }

  it('devuelve 20 por página con el total, y la segunda página trae el resto', async () => {
    const admin = await registrarAdministrador()
    await sembrarCuentas()

    const primera = await request(app).get('/api/admin/usuarios').set('Cookie', admin.cookie)
    expect(primera.status).toBe(200)
    expect(primera.body.usuarios).toHaveLength(20)
    expect(primera.body.paginacion).toEqual({
      pagina: 1,
      porPagina: 20,
      total: 26,
      totalPaginas: 2,
    })
    // La más reciente primero: la del administrador, registrada al final.
    expect(primera.body.usuarios[0].correo).toBe(DATOS_ADMIN.correo)

    const segunda = await request(app)
      .get('/api/admin/usuarios?pagina=2')
      .set('Cookie', admin.cookie)
    expect(segunda.body.usuarios).toHaveLength(6)
    const correos = [...primera.body.usuarios, ...segunda.body.usuarios].map(
      (u: { correo: string }) => u.correo,
    )
    expect(new Set(correos).size).toBe(26)
  })

  it('busca por nombre, apellido o correo sin distinguir mayúsculas', async () => {
    const admin = await registrarAdministrador()
    await sembrarCuentas()

    const porApellido = await request(app)
      .get('/api/admin/usuarios?q=turing')
      .set('Cookie', admin.cookie)
    expect(porApellido.body.usuarios.map((u: { correo: string }) => u.correo)).toEqual([
      'persona7@ejemplo.com',
    ])

    const nombreYApellido = await request(app)
      .get(`/api/admin/usuarios?q=${encodeURIComponent('persona07 TURING')}`)
      .set('Cookie', admin.cookie)
    expect(nombreYApellido.body.paginacion.total).toBe(1)

    const porCorreo = await request(app)
      .get('/api/admin/usuarios?q=grace@')
      .set('Cookie', admin.cookie)
    expect(porCorreo.body.usuarios[0].correo).toBe(DATOS_ADMIN.correo)
  })

  it('filtra por estado de la cuenta', async () => {
    const admin = await registrarAdministrador()
    await sembrarCuentas()

    const r = await request(app)
      .get('/api/admin/usuarios?estado=desactivada')
      .set('Cookie', admin.cookie)
    expect(r.body.paginacion.total).toBe(5)
    expect(
      r.body.usuarios.every((u: { estadoCuenta: string }) => u.estadoCuenta === 'desactivada'),
    ).toBe(true)
  })

  it('responde 400 con una página, un tamaño o un estado inválidos', async () => {
    const admin = await registrarAdministrador()
    for (const query of ['pagina=0', 'pagina=abc', 'porPagina=51', 'estado=borrada']) {
      const r = await request(app).get(`/api/admin/usuarios?${query}`).set('Cookie', admin.cookie)
      expect(r.status, query).toBe(400)
      expect(r.body.codigo).toBe('validacion')
    }
  })

  it('una página posterior a la última viene vacía, con el total', async () => {
    const admin = await registrarAdministrador()
    const r = await request(app).get('/api/admin/usuarios?pagina=9').set('Cookie', admin.cookie)
    expect(r.status).toBe(200)
    expect(r.body.usuarios).toEqual([])
    expect(r.body.paginacion.total).toBe(1)
  })
})

describe('iniciar sesión mientras se desactiva la cuenta', () => {
  // La desactivación toma la fila del usuario, la marca desactivada y borra
  // sus sesiones; aquí se queda a medio camino (sin confirmar) mientras la
  // persona inicia sesión. Sin el bloqueo en iniciarSesion, el inicio leía la
  // cuenta activa y creaba su sesión después del borrado: esa sesión
  // sobrevivía y volvía a dar acceso al reactivar la cuenta.
  it('no deja ninguna sesión viva', async () => {
    const ada = await registrar(DATOS_USUARIO)
    await prisma.sesion.deleteMany({ where: { idUsuario: ada.id } })
    // Con el pool ya abierto, el inicio de sesión no espera conexión.
    await Promise.all(
      Array.from({ length: 4 }, () => prisma.$transaction((tx) => tx.$queryRaw`SELECT 1`)),
    )

    let soltar!: () => void
    const suelta = new Promise<void>((r) => (soltar = r))
    let bloqueada!: () => void
    const yaBloqueada = new Promise<void>((r) => (bloqueada = r))
    const desactivacion = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM usuarios WHERE id_usuario = ${ada.id} FOR UPDATE`
        await tx.usuario.update({
          where: { idUsuario: ada.id },
          data: { estadoCuenta: 'desactivada' },
        })
        await tx.sesion.deleteMany({ where: { idUsuario: ada.id } })
        bloqueada()
        await suelta
      },
      { timeout: 20_000 },
    )
    await yaBloqueada

    const inicio = request(app)
      .post('/api/sesion')
      .send({ correo: DATOS_USUARIO.correo, contrasena: DATOS_USUARIO.contrasena })
      .then((r) => r)
    // Tiempo para que el inicio verifique la contraseña y llegue a la fila.
    await new Promise((r) => setTimeout(r, 1500))
    soltar()
    await desactivacion
    const respuesta = await inicio

    expect(respuesta.status).toBe(401)
    expect(respuesta.body.codigo).toBe('cuenta_desactivada')
    expect(await prisma.sesion.count({ where: { idUsuario: ada.id } })).toBe(0)
  }, 30_000)
})

describe('POST /api/admin/usuarios/:id/contrasena', () => {
  it('responde 403 a una cuenta de usuario', async () => {
    const usuario = await registrar(DATOS_USUARIO)
    const respuesta = await request(app)
      .post(`/api/admin/usuarios/${usuario.id}/contrasena`)
      .set('Cookie', usuario.cookie)
      .send({ contrasena: 'nueva-contrasena-larga' })
    expect(respuesta.status).toBe(403)
    expect(respuesta.body.codigo).toBe('no_autorizado')
  })

  it('restablece la contraseña, cierra las sesiones del usuario y acepta la nueva credencial', async () => {
    const usuario = await registrar(DATOS_USUARIO)
    const admin = await registrarAdministrador()

    // El usuario tiene una sesión activa antes del restablecimiento.
    expect((await request(app).get('/api/sesion').set('Cookie', usuario.cookie)).status).toBe(200)

    const respuesta = await request(app)
      .post(`/api/admin/usuarios/${usuario.id}/contrasena`)
      .set('Cookie', admin.cookie)
      .send({ contrasena: 'contrasena-nueva-larga' })
    expect(respuesta.status).toBe(204)

    // La sesión previa del usuario queda invalidada.
    expect(await prisma.sesion.count({ where: { idUsuario: usuario.id } })).toBe(0)
    expect((await request(app).get('/api/sesion').set('Cookie', usuario.cookie)).status).toBe(401)

    // La contraseña anterior ya no sirve; la nueva sí.
    expect(
      (
        await request(app)
          .post('/api/sesion')
          .send({ correo: DATOS_USUARIO.correo, contrasena: DATOS_USUARIO.contrasena })
      ).status,
    ).toBe(401)
    expect(
      (
        await request(app)
          .post('/api/sesion')
          .send({ correo: DATOS_USUARIO.correo, contrasena: 'contrasena-nueva-larga' })
      ).status,
    ).toBe(200)
  })

  it('responde 404 para un usuario inexistente', async () => {
    const admin = await registrarAdministrador()
    const respuesta = await request(app)
      .post('/api/admin/usuarios/00000000-0000-0000-0000-000000000000/contrasena')
      .set('Cookie', admin.cookie)
      .send({ contrasena: 'contrasena-nueva-larga' })
    expect(respuesta.status).toBe(404)
    expect(respuesta.body.codigo).toBe('usuario_no_encontrado')
  })

  it('responde 400 con detalle por campo si la contraseña es demasiado corta', async () => {
    const usuario = await registrar(DATOS_USUARIO)
    const admin = await registrarAdministrador()

    const respuesta = await request(app)
      .post(`/api/admin/usuarios/${usuario.id}/contrasena`)
      .set('Cookie', admin.cookie)
      .send({ contrasena: 'corta' })
    expect(respuesta.status).toBe(400)
    expect(respuesta.body.codigo).toBe('validacion')
    expect(respuesta.body.detallePorCampo.contrasena).toBeDefined()
  })
})

// ADM-02 (incremento 7 de Formación).
describe('PATCH /api/admin/usuarios/:id', () => {
  const DATOS_OTRO_ADMIN = { ...DATOS_ADMIN, nombre: 'Margaret', correo: 'margaret@ejemplo.com' }

  async function promover(datos: typeof DATOS_USUARIO) {
    const cuenta = await registrar(datos)
    await prisma.usuario.update({
      where: { idUsuario: cuenta.id },
      data: { tipoCuenta: 'administrador' },
    })
    return cuenta
  }

  function cambiar(cookie: string, id: string, estadoCuenta: unknown) {
    return request(app)
      .patch(`/api/admin/usuarios/${id}`)
      .set('Cookie', cookie)
      .send({ estadoCuenta })
  }

  it('responde 403 a una cuenta de usuario', async () => {
    const usuario = await registrar(DATOS_USUARIO)
    const otro = await registrar({ ...DATOS_USUARIO, correo: 'otra@ejemplo.com' })
    const respuesta = await cambiar(usuario.cookie, otro.id, 'desactivada')
    expect(respuesta.status).toBe(403)
    expect(respuesta.body.codigo).toBe('no_autorizado')
  })

  it('desactiva: cierra sus sesiones, no puede entrar y conserva sus datos; luego se reactiva', async () => {
    const usuario = await registrar(DATOS_USUARIO)
    const admin = await registrarAdministrador()

    const desactivar = await cambiar(admin.cookie, usuario.id, 'desactivada')
    expect(desactivar.status).toBe(200)
    expect(desactivar.body.usuario).toMatchObject({
      idUsuario: usuario.id,
      estadoCuenta: 'desactivada',
    })
    expect(desactivar.body.usuario.contrasena).toBeUndefined()

    expect(await prisma.sesion.count({ where: { idUsuario: usuario.id } })).toBe(0)
    expect((await request(app).get('/api/sesion').set('Cookie', usuario.cookie)).status).toBe(401)
    const ingreso = await request(app)
      .post('/api/sesion')
      .send({ correo: DATOS_USUARIO.correo, contrasena: DATOS_USUARIO.contrasena })
    expect(ingreso.body.codigo).toBe('cuenta_desactivada')
    // La cuenta no se borra.
    expect(await prisma.usuario.count({ where: { idUsuario: usuario.id } })).toBe(1)

    const activar = await cambiar(admin.cookie, usuario.id, 'activa')
    expect(activar.status).toBe(200)
    expect(activar.body.usuario.estadoCuenta).toBe('activa')
    expect(
      (
        await request(app)
          .post('/api/sesion')
          .send({ correo: DATOS_USUARIO.correo, contrasena: DATOS_USUARIO.contrasena })
      ).status,
    ).toBe(200)
  })

  it('no permite cambiar el estado de la propia cuenta', async () => {
    const admin = await registrarAdministrador()
    const respuesta = await cambiar(admin.cookie, admin.id, 'desactivada')
    expect(respuesta.status).toBe(400)
    expect(respuesta.body.detallePorCampo.estadoCuenta).toBeDefined()
    expect(
      (await prisma.usuario.findUniqueOrThrow({ where: { idUsuario: admin.id } })).estadoCuenta,
    ).toBe('activa')
  })

  it('valida el estado y responde 404 si la cuenta no existe', async () => {
    const admin = await registrarAdministrador()
    const usuario = await registrar(DATOS_USUARIO)
    expect((await cambiar(admin.cookie, usuario.id, 'borrada')).status).toBe(400)
    expect((await cambiar(admin.cookie, usuario.id, undefined)).status).toBe(400)
    const inexistente = await cambiar(
      admin.cookie,
      '00000000-0000-0000-0000-000000000000',
      'activa',
    )
    expect(inexistente.status).toBe(404)
  })

  // Con el bloqueo de las dos filas, el segundo encuentra a su autor ya
  // desactivado: la plataforma nunca se queda sin administradores activos.
  it('dos administradores que se desactivan a la vez no quedan los dos desactivados', async () => {
    for (let intento = 0; intento < 5; intento++) {
      await prisma.sesion.deleteMany()
      await prisma.usuario.deleteMany()
      const a = await promover(DATOS_ADMIN)
      const b = await promover(DATOS_OTRO_ADMIN)

      const [ra, rb] = await Promise.all([
        cambiar(a.cookie, b.id, 'desactivada'),
        cambiar(b.cookie, a.id, 'desactivada'),
      ])
      const activos = await prisma.usuario.count({
        where: { tipoCuenta: 'administrador', estadoCuenta: 'activa' },
      })
      expect(activos).toBe(1)
      // Una gana; la otra llega cuando su autor ya está desactivado: 403 si
      // ya pasó la revisión de sesión, 401 si su sesión ya se había cerrado.
      const estados = [ra.status, rb.status].sort()
      expect(estados[0]).toBe(200)
      expect([401, 403]).toContain(estados[1])
    }
  })
})
