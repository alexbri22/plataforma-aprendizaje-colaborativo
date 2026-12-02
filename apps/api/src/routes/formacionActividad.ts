import { Router, type Request } from 'express'
import { ErrorValidacion } from '../errores.js'
import { cargarContextoActividad } from '../middleware/contextoActividad.js'
import { exigirSesion } from '../middleware/sesion.js'
import type { UsuarioPublico } from '../services/cuentas/cuentas.service.js'
import {
  asignarCurso,
  cambiarRequerido,
  listarMisCursosDeActividades,
  marcarFormacionVista,
  obtenerFormacionDeActividad,
  quitarAsignacion,
  type ContextoFormacion,
  type DatosAsignacion,
} from '../services/formacion/actividad.service.js'

// Formación de una actividad (INT-01, incremento 7 de Formación). Cuelga de
// /actividades/{id}, así que cargarContextoActividad responde 404 a quien no
// es miembro, igual que el resto de rutas de la actividad. Quién puede
// asignar lo decide exigirAccion('configurar_formacion') en el servicio.
export const formacionActividadRouter = Router()

function contextoDe(req: Request): ContextoFormacion {
  const { actividad, membresia } = req.contextoActividad!
  return { idActividad: actividad.idActividad, estado: actividad.estado, membresia }
}

function validarAsignacion(cuerpo: unknown): DatosAsignacion {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  const detalle: Record<string, string> = {}
  if (typeof datos.idCurso !== 'string' || !datos.idCurso) detalle.idCurso = 'Elige un curso.'
  if (typeof datos.requerido !== 'boolean') {
    detalle.requerido = 'Indica si el curso es requerido o sugerido.'
  }
  const idMembresia = datos.idMembresia ?? null
  if (idMembresia !== null && (typeof idMembresia !== 'string' || !idMembresia)) {
    detalle.idMembresia = 'Elige a un participante de esta actividad.'
  }
  if (Object.keys(detalle).length > 0) throw new ErrorValidacion(detalle)
  return {
    idCurso: datos.idCurso as string,
    requerido: datos.requerido as boolean,
    idMembresia: idMembresia as string | null,
  }
}

// GET /api/me/formacion/actividades: los cursos que le asignaron a quien
// consulta en las actividades donde participa (para "Mi formación").
formacionActividadRouter.get('/me/formacion/actividades', exigirSesion, async (req, res) => {
  const actor = req.actor as UsuarioPublico
  res.status(200).json({ cursos: await listarMisCursosDeActividades(actor.idUsuario) })
})

// GET /api/actividades/{id}/formacion: lo que ve quien consulta. Quien
// organiza, todas las asignaciones con quién terminó cada curso; quien
// participa, las del grupo y las suyas, con su propio estado.
formacionActividadRouter.get(
  '/actividades/:id/formacion',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const actor = req.actor as UsuarioPublico
    res.status(200).json(await obtenerFormacionDeActividad(contextoDe(req), actor.idUsuario))
  },
)

// PUT /api/actividades/{id}/formacion/vista: quien participa ya vio sus
// cursos; los que tenía dejan de ser nuevos y se apaga el punto del menú.
formacionActividadRouter.put(
  '/actividades/:id/formacion/vista',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    await marcarFormacionVista(contextoDe(req))
    res.status(204).end()
  },
)

// POST /api/actividades/{id}/formacion { idCurso, requerido, idMembresia? }:
// asigna un curso a todo el grupo o, con idMembresia, a un participante.
formacionActividadRouter.post(
  '/actividades/:id/formacion',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const actor = req.actor as UsuarioPublico
    const ctx = contextoDe(req)
    await asignarCurso(ctx, validarAsignacion(req.body))
    res.status(201).json(await obtenerFormacionDeActividad(ctx, actor.idUsuario))
  },
)

// PATCH /api/actividades/{id}/formacion/{idAsignacion} { requerido }.
formacionActividadRouter.patch(
  '/actividades/:id/formacion/:idAsignacion',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const actor = req.actor as UsuarioPublico
    const requerido = (req.body as Record<string, unknown> | undefined)?.requerido
    if (typeof requerido !== 'boolean') {
      throw new ErrorValidacion({ requerido: 'Indica si el curso es requerido o sugerido.' })
    }
    const ctx = contextoDe(req)
    await cambiarRequerido(ctx, req.params.idAsignacion as string, requerido)
    res.status(200).json(await obtenerFormacionDeActividad(ctx, actor.idUsuario))
  },
)

// DELETE /api/actividades/{id}/formacion/{idAsignacion}: quita la
// asignación; el progreso de cada persona en el curso se queda.
formacionActividadRouter.delete(
  '/actividades/:id/formacion/:idAsignacion',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const actor = req.actor as UsuarioPublico
    const ctx = contextoDe(req)
    await quitarAsignacion(ctx, req.params.idAsignacion as string)
    res.status(200).json(await obtenerFormacionDeActividad(ctx, actor.idUsuario))
  },
)
