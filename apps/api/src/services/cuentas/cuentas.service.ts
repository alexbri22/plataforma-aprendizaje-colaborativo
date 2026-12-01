import { Prisma, type TipoCuenta } from '@prisma/client'
import { prisma } from '../../data/prisma.js'
import {
  ErrorCorreoDuplicado,
  ErrorCredencialesInvalidas,
  ErrorCuentaDesactivada,
  ErrorSinSesion,
} from '../../errores.js'
import { hashContrasena, verificarContrasena } from './contrasena.js'
import { calcularExpiracionAbsoluta, generarIdSesion, sesionInactivaDesde } from './sesiones.js'
import type { CredencialesValidadas, DatosRegistroValidados } from './validacion.js'

export interface UsuarioPublico {
  idUsuario: string
  nombre: string
  apellidoPaterno: string
  apellidoMaterno: string
  correo: string
  tipoCuenta: TipoCuenta
  /** Ruta relativa al API de la foto de perfil, versionada con su fecha para
   * que una foto nueva no se quede atrapada en la caché del navegador; null
   * si no ha subido ninguna (docs/diseno-desarrollo-nucleo.md §6.3). */
  fotoUrl: string | null
}

export interface SesionCreada {
  id: string
  expiraEn: Date
}

export interface FilaUsuario {
  idUsuario: string
  nombre: string
  apellidoPaterno: string
  apellidoMaterno: string
  correo: string
  tipoCuenta: TipoCuenta
  foto?: { actualizadaEn: Date } | null
}

// Solo la fecha de la foto, nunca su contenido: es lo único que hace falta
// para armar la URL y no arrastra el bytea en cada resolución de sesión.
export const INCLUIR_FOTO = { foto: { select: { actualizadaEn: true } } } as const

export function urlDeFoto(idUsuario: string, actualizadaEn: Date): string {
  return `/api/usuarios/${idUsuario}/foto?v=${actualizadaEn.getTime()}`
}

export function aUsuarioPublico(usuario: FilaUsuario): UsuarioPublico {
  return {
    idUsuario: usuario.idUsuario,
    nombre: usuario.nombre,
    apellidoPaterno: usuario.apellidoPaterno,
    apellidoMaterno: usuario.apellidoMaterno,
    correo: usuario.correo,
    tipoCuenta: usuario.tipoCuenta,
    fotoUrl: usuario.foto ? urlDeFoto(usuario.idUsuario, usuario.foto.actualizadaEn) : null,
  }
}

async function crearSesion(
  idUsuario: string,
  cliente: Prisma.TransactionClient = prisma,
): Promise<SesionCreada> {
  const sesion = await cliente.sesion.create({
    data: { id: generarIdSesion(), idUsuario, expiraEn: calcularExpiracionAbsoluta() },
  })
  return { id: sesion.id, expiraEn: sesion.expiraEn }
}

export async function registrarUsuario(
  datos: DatosRegistroValidados,
): Promise<{ usuario: UsuarioPublico; sesion: SesionCreada }> {
  const contrasenaHash = await hashContrasena(datos.contrasena)

  let usuario
  try {
    usuario = await prisma.usuario.create({
      data: {
        nombre: datos.nombre,
        apellidoPaterno: datos.apellidoPaterno,
        apellidoMaterno: datos.apellidoMaterno,
        nivelEstudios: datos.nivelEstudios,
        institucionEducativa: datos.institucionEducativa,
        correo: datos.correo,
        contrasena: contrasenaHash,
      },
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ErrorCorreoDuplicado()
    }
    throw error
  }

  // Registro | Al completarse, sesión iniciada y destino en mis actividades
  // (docs/diseno-desarrollo-nucleo.md §6.6).
  const sesion = await crearSesion(usuario.idUsuario)
  return { usuario: aUsuarioPublico(usuario), sesion }
}

export async function iniciarSesion(
  credenciales: CredencialesValidadas,
): Promise<{ usuario: UsuarioPublico; sesion: SesionCreada }> {
  const usuario = await prisma.usuario.findUnique({
    where: { correo: credenciales.correo },
    include: INCLUIR_FOTO,
  })

  // La respuesta no distingue correo inexistente de contraseña incorrecta
  // (docs/diseno-desarrollo-nucleo.md §3.2).
  if (!usuario || !(await verificarContrasena(usuario.contrasena, credenciales.contrasena))) {
    throw new ErrorCredencialesInvalidas()
  }

  if (usuario.estadoCuenta === 'desactivada') {
    throw new ErrorCuentaDesactivada()
  }

  // Verificar la contraseña tarda, y mientras tanto un administrador puede
  // desactivar la cuenta o restablecer su contraseña; ambos cierran las
  // sesiones. Una sesión creada después de ese cierre sobreviviría y volvería
  // a dar acceso al reactivar la cuenta. Por eso la sesión se crea con la fila
  // del usuario bloqueada (el mismo FOR UPDATE que toma cambiarEstadoCuenta) y
  // releyendo el estado y la contraseña que se verificaron.
  const sesion = await prisma.$transaction(async (tx) => {
    const [fila] = await tx.$queryRaw<{ estado_cuenta: string; contrasena: string }[]>`
      SELECT estado_cuenta, contrasena FROM usuarios
      WHERE id_usuario = ${usuario.idUsuario} FOR UPDATE`
    if (!fila || fila.contrasena !== usuario.contrasena) throw new ErrorCredencialesInvalidas()
    if (fila.estado_cuenta === 'desactivada') throw new ErrorCuentaDesactivada()
    return crearSesion(usuario.idUsuario, tx)
  })
  return { usuario: aUsuarioPublico(usuario), sesion }
}

export async function cerrarSesion(idSesion: string): Promise<void> {
  // Elimina el registro en el servidor, no solo la cookie del navegador
  // (docs/diseno-desarrollo-nucleo.md §3.2).
  await prisma.sesion.deleteMany({ where: { id: idSesion } })
}

/**
 * Resuelve la sesión a su usuario. `renovar` en false comprueba la sesión sin
 * contarla como actividad: las lecturas automáticas (sondeos) no deben impedir
 * el cierre por inactividad de un equipo que nadie está usando (§3.2).
 */
export async function obtenerActorPorSesion(
  idSesion: string,
  { renovar = true }: { renovar?: boolean } = {},
): Promise<UsuarioPublico> {
  const sesion = await prisma.sesion.findUnique({
    where: { id: idSesion },
    include: { usuario: { include: INCLUIR_FOTO } },
  })

  const ahora = new Date()
  const vencida =
    !sesion ||
    sesion.expiraEn < ahora ||
    sesionInactivaDesde(sesion.ultimaActividad, ahora) ||
    sesion.usuario.estadoCuenta === 'desactivada'

  if (vencida) {
    if (sesion) await prisma.sesion.delete({ where: { id: idSesion } }).catch(() => undefined)
    throw new ErrorSinSesion()
  }

  if (renovar) {
    await prisma.sesion.update({ where: { id: idSesion }, data: { ultimaActividad: ahora } })
  }

  return aUsuarioPublico(sesion.usuario)
}

/**
 * Nombre completo vigente de una persona, o null si la cuenta no existe. Es
 * la lectura que Formación usa para mostrar a quién pertenece una constancia
 * (docs/diseno-desarrollo-general.md §4.5): el nombre se lee al mostrarla y no
 * se copia, para que un cambio de nombre aprobado (nucleo §6.3) se refleje y
 * Formación no guarde datos de la cuenta.
 */
export async function nombreCompletoDe(idUsuario: string): Promise<string | null> {
  const usuario = await prisma.usuario.findUnique({
    where: { idUsuario },
    select: { nombre: true, apellidoPaterno: true, apellidoMaterno: true },
  })
  if (!usuario) return null
  return [usuario.nombre, usuario.apellidoPaterno, usuario.apellidoMaterno]
    .map((parte) => parte.trim())
    .filter(Boolean)
    .join(' ')
}
