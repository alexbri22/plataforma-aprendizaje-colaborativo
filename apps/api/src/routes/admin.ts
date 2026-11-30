import { Router } from 'express'
import { exigirAdministrador } from '../middleware/sesion.js'
import type { UsuarioPublico } from '../services/cuentas/cuentas.service.js'
import {
  cambiarEstadoCuenta,
  listarUsuarios,
  restablecerContrasena,
} from '../services/cuentas/admin.service.js'
import {
  aprobarSolicitud,
  listarSolicitudesPendientes,
  rechazarSolicitud,
} from '../services/cuentas/solicitudesNombre.service.js'
import {
  validarEstadoCuenta,
  validarNuevaContrasena,
  validarRechazoSolicitud,
} from '../services/cuentas/validacion.js'

// Panel de administración (docs/diseno-desarrollo-nucleo.md §6.5): listar
// cuentas, restablecer contraseña y activar o desactivar una cuenta (ADM-02,
// incremento 7 de Formación).
export const adminRouter = Router()

// GET /api/admin/usuarios: lista de cuentas con su estado.
adminRouter.get('/usuarios', exigirAdministrador, async (_req, res) => {
  const usuarios = await listarUsuarios()
  res.status(200).json({ usuarios })
})

// PATCH /api/admin/usuarios/:id: { estadoCuenta: 'activa' | 'desactivada' }.
// Desactivar cierra las sesiones de esa cuenta; nadie cambia la suya.
adminRouter.patch('/usuarios/:id', exigirAdministrador, async (req, res) => {
  const { estadoCuenta } = validarEstadoCuenta(req.body)
  const actor = req.actor as UsuarioPublico
  const usuario = await cambiarEstadoCuenta(actor.idUsuario, req.params.id as string, estadoCuenta)
  res.status(200).json({ usuario })
})

// POST /api/admin/usuarios/:id/contrasena: restablece la contraseña y cierra
// las sesiones del usuario afectado.
adminRouter.post('/usuarios/:id/contrasena', exigirAdministrador, async (req, res) => {
  const { contrasena } = validarNuevaContrasena(req.body)
  await restablecerContrasena(req.params.id as string, contrasena)
  res.status(204).end()
})

// Solicitudes de cambio de nombre (docs/diseno-desarrollo-nucleo.md §6.3).
// GET: las pendientes, de la más antigua a la más reciente.
adminRouter.get('/solicitudes-nombre', exigirAdministrador, async (_req, res) => {
  const solicitudes = await listarSolicitudesPendientes()
  res.status(200).json({ solicitudes })
})

// POST .../aprobar: aplica el nombre solicitado. 404 si ya no está pendiente.
adminRouter.post('/solicitudes-nombre/:id/aprobar', exigirAdministrador, async (req, res) => {
  await aprobarSolicitud(req.params.id as string)
  res.status(204).end()
})

// POST .../rechazar: la rechaza con un motivo opcional que la persona ve.
adminRouter.post('/solicitudes-nombre/:id/rechazar', exigirAdministrador, async (req, res) => {
  const { motivo } = validarRechazoSolicitud(req.body)
  await rechazarSolicitud(req.params.id as string, motivo)
  res.status(204).end()
})
