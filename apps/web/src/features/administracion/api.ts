import { CABECERA_SONDEO, type TipoCuenta } from '../cuentas/api'

const BASE_URL = import.meta.env.VITE_API_URL ?? ''

export type EstadoCuenta = 'activa' | 'desactivada'

export interface CuentaAdmin {
  idUsuario: string
  nombre: string
  apellidoPaterno: string
  apellidoMaterno: string
  correo: string
  tipoCuenta: TipoCuenta
  estadoCuenta: EstadoCuenta
  fechaRegistro: string
}

export class ErrorAdmin extends Error {}

const MENSAJE_SIN_CONEXION =
  'No pudimos conectar con el servidor. Verifica tu conexión e intenta de nuevo.'

async function leerMensajeError(respuesta: Response, mensajePorDefecto: string): Promise<string> {
  try {
    const cuerpo: unknown = await respuesta.json()
    if (cuerpo && typeof cuerpo === 'object' && 'mensaje' in cuerpo) {
      const { mensaje } = cuerpo as { mensaje: unknown }
      if (typeof mensaje === 'string' && mensaje.trim()) return mensaje
    }
  } catch {
    // el cuerpo no es JSON válido o está vacío; usamos el mensaje por defecto
  }
  return mensajePorDefecto
}

export interface PaginacionAdmin {
  pagina: number
  porPagina: number
  total: number
  totalPaginas: number
}

export interface FiltrosCuentas {
  pagina: number
  /** Palabras del nombre, los apellidos o el correo. */
  texto?: string
  estado?: EstadoCuenta
}

// GET /api/admin/usuarios?pagina&q&estado (docs/diseno-desarrollo-nucleo.md
// §6.5): una página de cuentas. La cookie de sesión viaja como httpOnly con
// credentials: 'include'. La autorización es del servidor
// (exigirAdministrador); aquí solo consumimos la respuesta.
export async function listarCuentas({
  pagina,
  texto,
  estado,
}: FiltrosCuentas): Promise<{ usuarios: CuentaAdmin[]; paginacion: PaginacionAdmin }> {
  const parametros = new URLSearchParams({ pagina: String(pagina) })
  if (texto) parametros.set('q', texto)
  if (estado) parametros.set('estado', estado)
  let respuesta: Response
  try {
    respuesta = await fetch(`${BASE_URL}/api/admin/usuarios?${parametros}`, {
      credentials: 'include',
    })
  } catch {
    throw new ErrorAdmin(MENSAJE_SIN_CONEXION)
  }

  if (!respuesta.ok) {
    throw new ErrorAdmin(
      await leerMensajeError(respuesta, 'No pudimos cargar las cuentas. Intenta de nuevo.'),
    )
  }

  return (await respuesta.json()) as { usuarios: CuentaAdmin[]; paginacion: PaginacionAdmin }
}

// PATCH /api/admin/usuarios/{id} (ADM-02): activa o desactiva una cuenta.
// Desactivar cierra sus sesiones; el servidor no deja cambiar la propia.
export async function cambiarEstadoCuenta(
  idUsuario: string,
  estadoCuenta: EstadoCuenta,
): Promise<CuentaAdmin> {
  let respuesta: Response
  try {
    respuesta = await fetch(`${BASE_URL}/api/admin/usuarios/${encodeURIComponent(idUsuario)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ estadoCuenta }),
    })
  } catch {
    throw new ErrorAdmin(MENSAJE_SIN_CONEXION)
  }

  if (!respuesta.ok) {
    throw new ErrorAdmin(
      await leerMensajeError(
        respuesta,
        estadoCuenta === 'desactivada'
          ? 'No pudimos desactivar la cuenta. Intenta de nuevo.'
          : 'No pudimos activar la cuenta. Intenta de nuevo.',
      ),
    )
  }
  const { usuario } = (await respuesta.json()) as { usuario: CuentaAdmin }
  return usuario
}

// POST /api/admin/usuarios/{id}/contrasena (docs/diseno-desarrollo-nucleo.md
// §6.5): restablece la contraseña. El servidor cierra las sesiones del usuario
// afectado.
export async function restablecerContrasena(idUsuario: string, contrasena: string): Promise<void> {
  let respuesta: Response
  try {
    respuesta = await fetch(`${BASE_URL}/api/admin/usuarios/${idUsuario}/contrasena`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ contrasena }),
    })
  } catch {
    throw new ErrorAdmin(MENSAJE_SIN_CONEXION)
  }

  if (!respuesta.ok) {
    throw new ErrorAdmin(
      await leerMensajeError(respuesta, 'No pudimos restablecer la contraseña. Intenta de nuevo.'),
    )
  }
}

/** Solicitud de cambio de nombre pendiente: el nombre actual de la cuenta y el
 * que pide (docs/diseno-desarrollo-nucleo.md §6.3). */
export interface SolicitudNombreAdmin {
  idSolicitud: string
  creadaEn: string
  solicitado: { nombre: string; apellidoPaterno: string; apellidoMaterno: string }
  usuario: {
    idUsuario: string
    nombre: string
    apellidoPaterno: string
    apellidoMaterno: string
    correo: string
  }
}

// GET /api/admin/solicitudes-nombre?pagina&porPagina: una página de las
// pendientes, de la más antigua a la más reciente.
export async function listarSolicitudesNombre(
  pagina: number,
  porPagina: number,
): Promise<{ solicitudes: SolicitudNombreAdmin[]; paginacion: PaginacionAdmin }> {
  let respuesta: Response
  try {
    // Se sondea cada pocos segundos: X-Sondeo evita que dejar la pestaña
    // abierta mantenga viva la sesión por inactividad.
    respuesta = await fetch(
      `${BASE_URL}/api/admin/solicitudes-nombre?pagina=${pagina}&porPagina=${porPagina}`,
      { credentials: 'include', headers: CABECERA_SONDEO },
    )
  } catch {
    throw new ErrorAdmin(MENSAJE_SIN_CONEXION)
  }

  if (!respuesta.ok) {
    throw new ErrorAdmin(
      await leerMensajeError(respuesta, 'No pudimos cargar las solicitudes de cambio de nombre.'),
    )
  }

  return (await respuesta.json()) as {
    solicitudes: SolicitudNombreAdmin[]
    paginacion: PaginacionAdmin
  }
}

async function resolverSolicitudNombre(
  idSolicitud: string,
  accion: 'aprobar' | 'rechazar',
  cuerpo: object | undefined,
  mensajePorDefecto: string,
): Promise<void> {
  let respuesta: Response
  try {
    respuesta = await fetch(`${BASE_URL}/api/admin/solicitudes-nombre/${idSolicitud}/${accion}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(cuerpo ?? {}),
    })
  } catch {
    throw new ErrorAdmin(MENSAJE_SIN_CONEXION)
  }

  if (!respuesta.ok) throw new ErrorAdmin(await leerMensajeError(respuesta, mensajePorDefecto))
}

// POST /api/admin/solicitudes-nombre/{id}/aprobar: aplica el nombre solicitado.
export function aprobarSolicitudNombre(idSolicitud: string): Promise<void> {
  return resolverSolicitudNombre(
    idSolicitud,
    'aprobar',
    undefined,
    'No pudimos aprobar la solicitud. Intenta de nuevo.',
  )
}

// POST /api/admin/solicitudes-nombre/{id}/rechazar: el motivo es opcional y la
// persona lo ve en su perfil.
export function rechazarSolicitudNombre(idSolicitud: string, motivo: string): Promise<void> {
  return resolverSolicitudNombre(
    idSolicitud,
    'rechazar',
    { motivo },
    'No pudimos rechazar la solicitud. Intenta de nuevo.',
  )
}
