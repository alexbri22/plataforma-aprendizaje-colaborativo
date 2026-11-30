import { Router } from 'express'
import { cargarContextoActividad } from '../middleware/contextoActividad.js'
import { exigirSesion } from '../middleware/sesion.js'
import { obtenerIdEquipoDeMembresia } from '../services/equipos/equipos.service.js'
import type { UsuarioPublico } from '../services/cuentas/cuentas.service.js'
import {
  agregarOPromoverCoorganizador,
  cerrarInscripcion,
  configurarFuncion,
  crearActividad,
  editarActividad,
  fijarLimitesEquipo,
  iniciarCierre,
  archivar,
  listarActividadesDeUsuario,
  listarParticipantes,
  nombreCompleto,
  obtenerActividadPorId,
  obtenerMembresiaActiva,
} from '../services/actividades/actividades.service.js'
import {
  validarDatosAgregarCoorganizador,
  validarDatosConfigurarFuncion,
  validarDatosCrearActividad,
  validarDatosEditarActividad,
  validarDatosLimitesEquipo,
  validarFuncion,
} from '../services/actividades/validacion.js'

export const actividadesRouter = Router()

// POST /api/actividades (docs/diseno-desarrollo-nucleo.md §7.7): crea la
// actividad y la membresía de organizador del actor.
actividadesRouter.post('/actividades', exigirSesion, async (req, res) => {
  const datos = validarDatosCrearActividad(req.body)
  const actor = req.actor as UsuarioPublico
  const actividad = await crearActividad(actor.idUsuario, nombreCompleto(actor), datos)
  res.status(201).json({ actividad })
})

// GET /api/actividades: actividades donde el actor tiene membresía, con su
// rol en cada una.
actividadesRouter.get('/actividades', exigirSesion, async (req, res) => {
  const actor = req.actor as UsuarioPublico
  const actividades = await listarActividadesDeUsuario(actor.idUsuario)
  res.status(200).json({ actividades })
})

// GET /api/actividades/{id} (docs/diseno-desarrollo-nucleo.md §7.7):
// actividad, configuración y capacidades del actor. 404 si el actor no es
// miembro (§3.3), resuelto por cargarContextoActividad.
actividadesRouter.get(
  '/actividades/:id',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const { membresia } = req.contextoActividad!
    // El equipo propio se compone aquí y no en actividades.service:
    // equipos.service ya depende de actividades.service, y pedírselo desde
    // allá cerraría el ciclo (mismo patrón que routes/historial.ts). Con él,
    // el cliente lleva a quien participa directo a su equipo.
    const [actividad, idMiEquipo] = await Promise.all([
      obtenerActividadPorId(req.params.id as string, membresia),
      obtenerIdEquipoDeMembresia(membresia.idMembresia),
    ])
    res.status(200).json({ actividad: { ...actividad, idMiEquipo } })
  },
)

// PATCH /api/actividades/{id}: corrige la descripción, los equipos esperados
// o las fechas. Devuelve la actividad y los calendarios que no pudieron
// recalcularse al mover las fechas.
actividadesRouter.patch(
  '/actividades/:id',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const { membresia } = req.contextoActividad!
    const actor = req.actor as UsuarioPublico
    const cambios = validarDatosEditarActividad(req.body)
    const { calendariosSinRecalcular, ...actividad } = await editarActividad(
      req.params.id as string,
      cambios,
      actor.idUsuario,
      membresia,
    )
    res.status(200).json({ actividad, calendariosSinRecalcular })
  },
)

// PUT /api/actividades/{id}/configuracion/{funcion}: fija el estado de una
// función de seguimiento.
actividadesRouter.put(
  '/actividades/:id/configuracion/:funcion',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const { membresia } = req.contextoActividad!
    const actor = req.actor as UsuarioPublico
    const funcion = validarFuncion(req.params.funcion)
    const estadoNuevo = validarDatosConfigurarFuncion(funcion, req.body)

    const actividad = await configurarFuncion(
      req.params.id as string,
      funcion,
      estadoNuevo,
      actor.idUsuario,
      membresia,
    )
    res.status(200).json({ actividad })
  },
)

// POST /api/actividades/{id}/inscripcion/cierre (docs/diseno-desarrollo-nucleo.md
// §7.4 y §7.7): cierra la inscripción y pasa a formación de equipos.
actividadesRouter.post(
  '/actividades/:id/inscripcion/cierre',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const { membresia } = req.contextoActividad!
    const actor = req.actor as UsuarioPublico
    const actividad = await cerrarInscripcion(req.params.id as string, actor.idUsuario, membresia)
    res.status(200).json({ actividad })
  },
)

// POST /api/actividades/{id}/cierre (docs/diseno-desarrollo-nucleo.md §7.4 y
// §7.7): inicia el periodo de cierre.
actividadesRouter.post(
  '/actividades/:id/cierre',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const { membresia } = req.contextoActividad!
    const actor = req.actor as UsuarioPublico
    const actividad = await iniciarCierre(req.params.id as string, actor.idUsuario, membresia)
    res.status(200).json({ actividad })
  },
)

// POST /api/actividades/{id}/archivo (nucleo §7.4): archiva la actividad
// antes de que venza el plazo de cierre.
actividadesRouter.post(
  '/actividades/:id/archivo',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const { membresia } = req.contextoActividad!
    const actor = req.actor as UsuarioPublico
    const actividad = await archivar(req.params.id as string, actor.idUsuario, membresia)
    res.status(200).json({ actividad })
  },
)

// PUT /api/actividades/{id}/formacion/limites: tamaño mínimo y máximo de un
// equipo (nucleo §8.8, P-27).
actividadesRouter.put(
  '/actividades/:id/formacion/limites',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const { membresia } = req.contextoActividad!
    const actor = req.actor as UsuarioPublico
    const cambios = validarDatosLimitesEquipo(req.body)
    const actividad = await fijarLimitesEquipo(
      req.params.id as string,
      cambios,
      actor.idUsuario,
      membresia,
    )
    res.status(200).json({ actividad })
  },
)

// PUT /api/actividades/{id}/coorganizadores/{idUsuario} (docs/diseno-desarrollo-nucleo.md
// §7.6 y §7.7): agrega o promueve a un co-organizador, con su conjunto de
// permisos. Retirar el rol (DELETE) no está en este incremento (ver la nota
// en actividades.service.ts, agregarOPromoverCoorganizador).
actividadesRouter.put(
  '/actividades/:id/coorganizadores/:idUsuario',
  exigirSesion,
  cargarContextoActividad,
  async (req, res) => {
    const { membresia } = req.contextoActividad!
    const actor = req.actor as UsuarioPublico
    const datos = validarDatosAgregarCoorganizador(req.body)

    const actividad = await agregarOPromoverCoorganizador(
      req.params.id as string,
      req.params.idUsuario as string,
      datos.permisos,
      actor.idUsuario,
      membresia,
    )
    res.status(200).json({ actividad })
  },
)

// GET /api/actividades/:id/participantes: miembros activos con rol
// participante. Solo para miembros de la actividad; a quien no lo es se le
// responde como si no existiera.
actividadesRouter.get('/actividades/:id/participantes', exigirSesion, async (req, res) => {
  const actor = req.actor as UsuarioPublico
  const id = req.params.id as string
  await obtenerMembresiaActiva(actor.idUsuario, id)
  const participantes = await listarParticipantes(id)
  res.status(200).json({ participantes })
})
