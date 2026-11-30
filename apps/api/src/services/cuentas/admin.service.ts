import type { EstadoCuenta, Prisma, TipoCuenta } from '@prisma/client'
import { prisma } from '../../data/prisma.js'
import { ErrorSinPermiso, ErrorUsuarioNoEncontrado, ErrorValidacion } from '../../errores.js'
import { hashContrasena } from './contrasena.js'

// Superficie administrativa del módulo de Cuentas (docs/diseno-desarrollo-nucleo.md
// §6.5). El panel de administración no escribe sobre las tablas del núcleo:
// consume estas operaciones porque el estado de la cuenta es dominio del
// núcleo (docs/diseno-desarrollo-general.md §3.4).

// A diferencia de UsuarioPublico, esta vista incluye estado y fecha de
// registro porque son justo lo que el administrador gestiona
// (docs/diseno-desarrollo-general.md §7.2, "lista de usuarios registrados con
// su estado"). El correo se expone aquí de forma deliberada: es el
// identificador con el que el administrador reconoce la cuenta, no un dato de
// usuario a usuario (la restricción de §7.2 es entre cuentas de usuario).
export interface UsuarioAdmin {
  idUsuario: string
  nombre: string
  apellidoPaterno: string
  apellidoMaterno: string
  correo: string
  tipoCuenta: TipoCuenta
  estadoCuenta: EstadoCuenta
  fechaRegistro: Date
}

const SELECT_USUARIO_ADMIN = {
  idUsuario: true,
  nombre: true,
  apellidoPaterno: true,
  apellidoMaterno: true,
  correo: true,
  tipoCuenta: true,
  estadoCuenta: true,
  fechaRegistro: true,
} as const

export interface FiltrosUsuarios {
  /** Palabras a buscar en el nombre, los apellidos o el correo. */
  texto?: string
  estadoCuenta?: EstadoCuenta
}

export interface PaginaDeUsuarios {
  usuarios: UsuarioAdmin[]
  paginacion: { pagina: number; porPagina: number; total: number; totalPaginas: number }
}

/** Una página de cuentas, de la más reciente a la más antigua. Cada palabra
 * del texto debe aparecer en el nombre, en un apellido o en el correo, así
 * "ada lovelace" encuentra a Ada Lovelace. El id desempata para que una cuenta
 * no salte de una página a otra entre dos peticiones. */
export async function listarUsuarios(
  { pagina, porPagina }: { pagina: number; porPagina: number },
  { texto, estadoCuenta }: FiltrosUsuarios = {},
): Promise<PaginaDeUsuarios> {
  const palabras = texto ? texto.split(/\s+/).filter(Boolean) : []
  const where: Prisma.UsuarioWhereInput = {
    ...(estadoCuenta ? { estadoCuenta } : {}),
    AND: palabras.map((palabra) => ({
      OR: (['nombre', 'apellidoPaterno', 'apellidoMaterno', 'correo'] as const).map((campo) => ({
        [campo]: { contains: palabra, mode: 'insensitive' as const },
      })),
    })),
  }
  const [usuarios, total] = await prisma.$transaction([
    prisma.usuario.findMany({
      where,
      select: SELECT_USUARIO_ADMIN,
      orderBy: [{ fechaRegistro: 'desc' }, { idUsuario: 'asc' }],
      skip: (pagina - 1) * porPagina,
      take: porPagina,
    }),
    prisma.usuario.count({ where }),
  ])
  return {
    usuarios,
    paginacion: { pagina, porPagina, total, totalPaginas: Math.ceil(total / porPagina) },
  }
}

/**
 * Activa o desactiva una cuenta (ADM-02, docs/diseno-desarrollo-formacion.md
 * §12.7). Desactivar cierra sus sesiones en la misma transacción y no borra
 * nada: su contenido, membresías y progreso se conservan. El inicio de sesión
 * y cada petición ya rechazan una cuenta desactivada (cuentas.service.ts).
 *
 * Nadie cambia el estado de su propia cuenta. Se bloquean las dos filas, la de
 * quien actúa y la afectada, en orden de id para no caer en un abrazo mortal, y
 * con ellas bloqueadas se vuelve a comprobar que quien actúa siga siendo un
 * administrador activo: si dos administradores se desactivan uno al otro a la
 * vez, el segundo encuentra que ya no puede y la plataforma no se queda sin
 * administradores.
 */
export async function cambiarEstadoCuenta(
  idActor: string,
  idUsuario: string,
  estadoCuenta: EstadoCuenta,
): Promise<UsuarioAdmin> {
  if (idActor === idUsuario) {
    throw new ErrorValidacion({ estadoCuenta: 'No puedes cambiar el estado de tu propia cuenta.' })
  }

  return prisma.$transaction(async (tx) => {
    const filas = await tx.$queryRaw<
      { id_usuario: string; tipo_cuenta: TipoCuenta; estado_cuenta: EstadoCuenta }[]
    >`SELECT id_usuario, tipo_cuenta, estado_cuenta FROM usuarios
      WHERE id_usuario IN (${idActor}, ${idUsuario})
      ORDER BY id_usuario FOR UPDATE`
    const actor = filas.find((f) => f.id_usuario === idActor)
    if (!filas.some((f) => f.id_usuario === idUsuario)) throw new ErrorUsuarioNoEncontrado()
    if (!actor || actor.tipo_cuenta !== 'administrador' || actor.estado_cuenta !== 'activa') {
      throw new ErrorSinPermiso('Tu cuenta ya no puede administrar cuentas.')
    }

    const usuario = await tx.usuario.update({
      where: { idUsuario },
      data: { estadoCuenta },
      select: SELECT_USUARIO_ADMIN,
    })
    if (estadoCuenta === 'desactivada') {
      await tx.sesion.deleteMany({ where: { idUsuario } })
    }
    return usuario
  })
}

// Restablecimiento de contraseña de soporte (docs/diseno-desarrollo-nucleo.md
// §6.5). Cierra las sesiones del usuario afectado en la misma transacción que
// el cambio: una contraseña restablecida no debe dejar viva ninguna sesión
// abierta con la credencial anterior, igual que el flujo de recuperación por
// enlace cierra las sesiones al fijar la nueva (§6.5).
export async function restablecerContrasena(idUsuario: string, contrasena: string): Promise<void> {
  const existe = await prisma.usuario.findUnique({
    where: { idUsuario },
    select: { idUsuario: true },
  })
  if (!existe) throw new ErrorUsuarioNoEncontrado()

  const contrasenaHash = await hashContrasena(contrasena)

  await prisma.$transaction([
    prisma.usuario.update({ where: { idUsuario }, data: { contrasena: contrasenaHash } }),
    prisma.sesion.deleteMany({ where: { idUsuario } }),
  ])
}
