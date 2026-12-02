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
  validarFiltrosUsuarios,
  validarNuevaContrasena,
  validarPaginacionAdmin,
  validarRechazoSolicitud,
} from '../services/cuentas/validacion.js'

// Panel de administración (docs/diseno-desarrollo-nucleo.md §6.5): listar
// cuentas, restablecer contraseña y activar o desactivar una cuenta (ADM-02,
// incremento 7 de Formación).
export const adminRouter = Router()

// GET /api/admin/usuarios?pagina&porPagina&q&estado: una página de cuentas
// con su estado. Responde { usuarios, paginacion }.
adminRouter.get('/usuarios', exigirAdministrador, async (req, res) => {
  const query = req.query as Record<string, unknown>
  const pagina = validarPaginacionAdmin(query)
  res.status(200).json(await listarUsuarios(pagina, validarFiltrosUsuarios(query)))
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
// GET ?pagina&porPagina: las pendientes, de la más antigua a la más
// reciente. Responde { solicitudes, paginacion }.
adminRouter.get('/solicitudes-nombre', exigirAdministrador, async (req, res) => {
  const pagina = validarPaginacionAdmin(req.query as Record<string, unknown>)
  res.status(200).json(await listarSolicitudesPendientes(pagina))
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
