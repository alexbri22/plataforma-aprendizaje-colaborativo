import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { type Express } from 'express'
import { config } from './config.js'
import { manejadorErrores } from './middleware/manejadorErrores.js'
import { resolverSesion } from './middleware/sesion.js'
import { actividadesRouter } from './routes/actividades.js'
import { adminRouter } from './routes/admin.js'
import { bitacoraRouter } from './routes/bitacora.js'
import { clavesRouter } from './routes/claves.js'
import { comentariosRouter } from './routes/comentarios.js'
import { constanciasRouter } from './routes/constancias.js'
import { elementosRouter } from './routes/elementos.js'
import { equiposRouter } from './routes/equipos.js'
import { historialRouter } from './routes/historial.js'
import { insigniasRouter } from './routes/insignias.js'
import { cuentasRouter } from './routes/cuentas.js'
import { adminCursosRouter, cursosRouter } from './routes/cursos.js'
import { healthRouter } from './routes/health.js'
import { periodosRouter } from './routes/periodos.js'
import { publicacionesRouter } from './routes/publicaciones.js'
import { ponderacionRouter } from './routes/ponderacion.js'
import { respuestasRouter } from './routes/respuestas.js'
import { calificacionesRouter } from './routes/calificaciones.js'
import { adminRevisionesRouter, propuestasRouter } from './routes/propuestas.js'
import { formacionActividadRouter } from './routes/formacionActividad.js'
import { progresoRouter } from './routes/progreso.js'
import { adminRutasRouter, rutasRouter } from './routes/rutas.js'
import { tareasRouter } from './routes/tareas.js'
import { LIMITE_JSON_FORMACION, adminRecursosRouter, recursosRouter } from './routes/recursos.js'

// Cada preview de Vercel vive en un subdominio *.vercel.app distinto e
// impredecible (uno por rama/PR) — no se puede precargar en WEB_ORIGIN.
// Ampliar el permiso a ese patrón es seguro: la cookie de sesión usa
// SameSite=Lax (sesiones.ts), que ya impide que un origen ajeno la reciba
// en una petición cruzada, sin importar lo que decida CORS.
const ORIGEN_VERCEL = /^https:\/\/[a-z0-9-]+\.vercel\.app$/

export function createApp(): Express {
  const app = express()

  // El despliegue real siempre llega detrás de un proxy inverso (Vercel
  // incluido: sus funciones no reciben conexiones directas). Sin esto,
  // req.ip resuelve a la IP interna del proxy para todas las peticiones,
  // así que limitadorRegistro/limitadorSesion compartirían un único
  // contador entre todos los visitantes en vez de uno por IP real.
  app.set('trust proxy', true)

  // Lista de orígenes permitidos y credenciales habilitadas, para que la
  // cookie de sesión viaje entre orígenes distintos en desarrollo
  // (docs/diseno-desarrollo-nucleo.md §3.2). Sin origen (curl, health
  // checks) se deja pasar. El navegador manda Origin incluso en peticiones
  // same-origin cuando el método no es GET, así que aunque el despliegue
  // en Vercel sirve todo desde el mismo dominio, esta lista igual se
  // evalúa en cada POST/DELETE.
  app.use(
    cors({
      origin(origen, callback) {
        if (!origen || config.webOrigins.includes(origen) || ORIGEN_VERCEL.test(origen)) {
          callback(null, true)
          return
        }
        callback(new Error('Origen no permitido por CORS'))
      },
      credentials: true,
    }),
  )
  // Antes del parser general: las rutas de recursos y cursos aceptan cuerpos más
  // grandes (ver LIMITE_JSON_FORMACION). Un cuerpo ya leído aquí no se vuelve a
  // leer abajo.
  app.use('/api/admin/recursos', express.json({ limit: LIMITE_JSON_FORMACION }))
  app.use('/api/admin/cursos', express.json({ limit: LIMITE_JSON_FORMACION }))
  // Las propuestas usan los mismos editores, con los mismos textos.
  app.use('/api/me/propuestas', express.json({ limit: LIMITE_JSON_FORMACION }))
  app.use(express.json())
  app.use(cookieParser())
  app.use(resolverSesion)

  app.use('/health', healthRouter)
  // También bajo /api: en Vercel la función solo está mapeada a ese
  // prefijo (ver api/servidor.ts y el rewrite en vercel.json), así que
  // /health a secas no es alcanzable ahí.
  app.use('/api/health', healthRouter)
  app.use('/api', cuentasRouter)
  app.use('/api/admin', adminRouter)
  app.use('/api/admin', adminRecursosRouter)
  app.use('/api/admin', adminCursosRouter)
  app.use('/api/admin', adminRutasRouter)
  app.use('/api/admin', adminRevisionesRouter)
  app.use('/api', actividadesRouter)
  app.use('/api', clavesRouter)
  app.use('/api', periodosRouter)
  app.use('/api', publicacionesRouter)
  app.use('/api', ponderacionRouter)
  app.use('/api', respuestasRouter)
  app.use('/api', calificacionesRouter)
  app.use('/api', equiposRouter)
  app.use('/api', elementosRouter)
  app.use('/api', bitacoraRouter)
  app.use('/api', comentariosRouter)
  app.use('/api', tareasRouter)
  app.use('/api', insigniasRouter)
  app.use('/api', historialRouter)
  app.use('/api', recursosRouter)
  app.use('/api', cursosRouter)
  app.use('/api', progresoRouter)
  app.use('/api', rutasRouter)
  app.use('/api', constanciasRouter)
  app.use('/api', propuestasRouter)
  app.use('/api', formacionActividadRouter)

  app.use(manejadorErrores)

  return app
}
