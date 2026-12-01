import type { EstadoActividad, Prisma } from '@prisma/client'
import { MAX_CURSOS_ACTIVIDAD } from '@plataforma/shared'
import { prisma } from '../../data/prisma.js'
import {
  ErrorAsignacionNoEncontrada,
  ErrorCursoNoEncontrado,
  ErrorValidacion,
} from '../../errores.js'
import {
  autorizarAccion,
  bloquearActividadParaFormacion,
  exigirAccion,
  listarMembresiasParaFormacion,
  listarParticipantes,
  type MembresiaConPermisos,
} from '../actividades/actividades.service.js'
import { INCLUIR_RESUMEN, aResumenPublico } from './cursos.service.js'

/*
 * Formación de una actividad (INT-01, incremento 7; docs/diseno-desarrollo-
 * formacion.md, nota del incremento 7). Quien organiza asigna cursos
 * publicados, como requeridos o sugeridos, a todo el grupo o a un solo
 * participante. No bloquea nada de la actividad: es una indicación clara y
 * un seguimiento de quién terminó.
 *
 * Fronteras: la tabla cursos_de_actividad es de Formación. De Actividades se
 * usan solo sus servicios: exigirAccion (la única matriz de permisos) y
 * listarParticipantes; sus tablas no se leen aquí. Lo que ve quien organiza
 * de cada persona es solo si terminó el curso y cuándo: ni su avance dentro
 * del curso, ni sus respuestas, ni sus reflexiones.
 *
 * Concurrencia: cada escritura toma la fila de la actividad con FOR UPDATE
 * (bloquearActividadParaFormacion, de Actividades) y autoriza con la fase y
 * la membresía releídas bajo ese bloqueo. Así dos asignaciones a la vez no
 * repiten un curso ni pasan el límite, y ninguna entra después de que la
 * actividad se archive (el archivo cambia esa misma fila) o de que a quien
 * escribe le quiten el permiso.
 */

/** Lo que el servicio necesita del contexto de la actividad. */
export interface ContextoFormacion {
  idActividad: string
  estado: EstadoActividad
  membresia: MembresiaConPermisos & { idMembresia: string }
}

export type EstadoEnCurso = 'sin_empezar' | 'en_curso' | 'terminado'

export interface CursoAsignado {
  idAsignacion: string
  requerido: boolean
  fechaAsignacion: string
  /** Null: para todo el grupo. */
  destinatario: { idMembresia: string; nombre: string } | null
  curso: {
    idCurso: string
    titulo: string
    resumen: string
    duracionMin: number
    numLecciones: number
    /** False si el curso se retiró del catálogo: queda como referencia. */
    disponible: boolean
  }
  /** Solo para quien participa: su propio estado en el curso. */
  miEstado?: EstadoEnCurso
  /** Solo para quien participa: se asignó después de la última vez que vio
   * esta pantalla (o nunca la ha visto). */
  nuevo?: boolean
  /** Solo para quien organiza: quién lo terminó, sin más detalle. */
  avance?: { idMembresia: string; nombre: string; fechaFinalizacion: string | null }[]
}

export interface FormacionDeActividad {
  vista: 'organiza' | 'participa'
  /** Si quien consulta puede asignar, cambiar o quitar cursos ahora. */
  puedeConfigurar: boolean
  /** Solo para quien participa: cuántos cursos son nuevos para él. Enciende
   * el punto de "Formación" en el menú hasta que entra a verla. */
  sinVer?: number
  asignaciones: CursoAsignado[]
  /** Solo para quien organiza: a quién se le puede asignar un curso. */
  participantes?: { idMembresia: string; nombre: string }[]
}

/** Bloquea la actividad y vuelve a autorizar con lo que hay bajo el bloqueo:
 * la comprobación previa (exigirConfigurar) usa lo que leyó la petición al
 * llegar y solo sirve para responder pronto. */
async function bloquearYAutorizar(tx: Prisma.TransactionClient, ctx: ContextoFormacion) {
  const vigente = await bloquearActividadParaFormacion(
    tx,
    ctx.idActividad,
    ctx.membresia.idMembresia,
  )
  exigirConfigurar({ ...ctx, ...vigente })
}

function puedeConfigurar(ctx: ContextoFormacion): boolean {
  return autorizarAccion(ctx.membresia, 'configurar_formacion', ctx.estado).concedido
}

function exigirConfigurar(ctx: ContextoFormacion): void {
  exigirAccion(
    ctx.membresia,
    'configurar_formacion',
    ctx.estado,
    'Una actividad archivada ya no cambia su formación.',
  )
}

const SELECT_ASIGNACION = {
  idAsignacion: true,
  idMembresia: true,
  requerido: true,
  fechaAsignacion: true,
  curso: { include: INCLUIR_RESUMEN },
} satisfies Prisma.CursoDeActividadSelect

/** La formación de la actividad tal como la ve quien consulta. */
export async function obtenerFormacionDeActividad(
  ctx: ContextoFormacion,
  idUsuario: string,
): Promise<FormacionDeActividad> {
  const organiza = ctx.membresia.rol !== 'participante'
  const filas = await prisma.cursoDeActividad.findMany({
    where: organiza
      ? { idActividad: ctx.idActividad }
      : {
          idActividad: ctx.idActividad,
          OR: [{ idMembresia: null }, { idMembresia: ctx.membresia.idMembresia }],
        },
    select: SELECT_ASIGNACION,
    orderBy: [{ fechaAsignacion: 'asc' }, { idAsignacion: 'asc' }],
  })

  const participantes = await listarParticipantes(ctx.idActividad)
  const nombreDe = new Map(participantes.map((p) => [p.idMembresia, p.nombre]))

  // Para quien participa: lo asignado después de la última vez que vio esta
  // pantalla es nuevo. Sin vista registrada, todo lo es.
  const vistaEn = organiza
    ? null
    : ((
        await prisma.vistaFormacionActividad.findUnique({
          where: { idMembresia: ctx.membresia.idMembresia },
          select: { vistaEn: true },
        })
      )?.vistaEn ?? null)

  // Quién terminó qué: solo la fecha de finalización de sus inscripciones,
  // de los cursos de esta actividad y de las personas que importan aquí.
  const idsUsuario = organiza ? participantes.map((p) => p.idUsuario) : [idUsuario]
  const inscripciones = await prisma.inscripcionCurso.findMany({
    where: {
      idUsuario: { in: idsUsuario },
      idCurso: { in: [...new Set(filas.map((f) => f.curso.idCurso))] },
    },
    select: { idUsuario: true, idCurso: true, fechaFinalizacion: true },
  })
  const inscripcionDe = (idUsuarioI: string, idCurso: string) =>
    inscripciones.find((i) => i.idUsuario === idUsuarioI && i.idCurso === idCurso)

  const asignaciones = filas
    // Una asignación individual a alguien que ya no participa no se muestra.
    .filter((f) => f.idMembresia === null || nombreDe.has(f.idMembresia))
    .map((f): CursoAsignado => {
      const resumen = aResumenPublico(f.curso)
      const base: CursoAsignado = {
        idAsignacion: f.idAsignacion,
        requerido: f.requerido,
        fechaAsignacion: f.fechaAsignacion.toISOString(),
        destinatario: f.idMembresia
          ? { idMembresia: f.idMembresia, nombre: nombreDe.get(f.idMembresia) as string }
          : null,
        curso: {
          idCurso: resumen.idCurso,
          titulo: resumen.titulo,
          resumen: resumen.resumen,
          duracionMin: resumen.duracionMin,
          numLecciones: resumen.numLecciones,
          disponible: f.curso.estatus === 'publicado',
        },
      }
      if (!organiza) {
        const propia = inscripcionDe(idUsuario, f.curso.idCurso)
        return {
          ...base,
          miEstado: !propia ? 'sin_empezar' : propia.fechaFinalizacion ? 'terminado' : 'en_curso',
          nuevo: vistaEn === null || f.fechaAsignacion > vistaEn,
        }
      }
      const a = f.idMembresia
        ? participantes.filter((p) => p.idMembresia === f.idMembresia)
        : participantes
      return {
        ...base,
        avance: a.map((p) => ({
          idMembresia: p.idMembresia,
          nombre: p.nombre,
          fechaFinalizacion:
            inscripcionDe(p.idUsuario, f.curso.idCurso)?.fechaFinalizacion?.toISOString() ?? null,
        })),
      }
    })

  return {
    vista: organiza ? 'organiza' : 'participa',
    puedeConfigurar: puedeConfigurar(ctx),
    ...(organiza ? {} : { sinVer: asignaciones.filter((a) => a.nuevo).length }),
    asignaciones,
    ...(organiza
      ? {
          participantes: participantes.map((p) => ({
            idMembresia: p.idMembresia,
            nombre: p.nombre,
          })),
        }
      : {}),
  }
}

export interface DatosAsignacion {
  idCurso: string
  requerido: boolean
  /** Null o ausente: para todo el grupo. */
  idMembresia: string | null
}

/** Asigna un curso publicado a todo el grupo o a un participante. */
/** Un curso que le asignaron a una persona en una de sus actividades, para
 * "Mi formación". */
export interface CursoDeMisActividades {
  idAsignacion: string
  requerido: boolean
  actividad: { idActividad: string; nombre: string }
  curso: CursoAsignado['curso']
  miEstado: EstadoEnCurso
}

/** Lo que le pidieron a una persona en las actividades donde participa y que
 * siguen en curso (no archivadas): los cursos del grupo y los suyos. Primero
 * los requeridos; dentro, del más antiguo al más reciente. Las actividades
 * donde organiza no cuentan: ahí asigna, no toma. */
export async function listarMisCursosDeActividades(
  idUsuario: string,
): Promise<CursoDeMisActividades[]> {
  const membresias = (await listarMembresiasParaFormacion(idUsuario)).filter(
    (m) => m.rol === 'participante' && m.estado !== 'archivada',
  )
  if (membresias.length === 0) return []
  const actividadDe = new Map(membresias.map((m) => [m.idActividad, m]))

  const filas = await prisma.cursoDeActividad.findMany({
    where: {
      OR: membresias.map((m) => ({
        idActividad: m.idActividad,
        OR: [{ idMembresia: null }, { idMembresia: m.idMembresia }],
      })),
    },
    select: { ...SELECT_ASIGNACION, idActividad: true },
    orderBy: [{ requerido: 'desc' }, { fechaAsignacion: 'asc' }, { idAsignacion: 'asc' }],
  })
  const inscripciones = await prisma.inscripcionCurso.findMany({
    where: { idUsuario, idCurso: { in: [...new Set(filas.map((f) => f.curso.idCurso))] } },
    select: { idCurso: true, fechaFinalizacion: true },
  })
  const inscripcionDe = new Map(inscripciones.map((i) => [i.idCurso, i]))

  return filas.map((f) => {
    const resumen = aResumenPublico(f.curso)
    const propia = inscripcionDe.get(f.curso.idCurso)
    return {
      idAsignacion: f.idAsignacion,
      requerido: f.requerido,
      actividad: {
        idActividad: f.idActividad,
        nombre: actividadDe.get(f.idActividad)!.nombre,
      },
      curso: {
        idCurso: resumen.idCurso,
        titulo: resumen.titulo,
        resumen: resumen.resumen,
        duracionMin: resumen.duracionMin,
        numLecciones: resumen.numLecciones,
        disponible: f.curso.estatus === 'publicado',
      },
      miEstado: !propia ? 'sin_empezar' : propia.fechaFinalizacion ? 'terminado' : 'en_curso',
    }
  })
}

/** Quien participa vio la formación de su actividad: lo asignado hasta ahora
 * deja de ser nuevo. Si dos peticiones llegan a la vez se queda la fecha más
 * reciente, nunca una anterior. Para quien organiza no hay nada que marcar. */
export async function marcarFormacionVista(ctx: ContextoFormacion): Promise<void> {
  if (ctx.membresia.rol !== 'participante') return
  await prisma.$executeRaw`
    INSERT INTO vistas_formacion_actividad (id_membresia, vista_en)
    VALUES (${ctx.membresia.idMembresia}, now())
    ON CONFLICT (id_membresia)
    DO UPDATE SET vista_en = GREATEST(vistas_formacion_actividad.vista_en, EXCLUDED.vista_en)`
}

export async function asignarCurso(ctx: ContextoFormacion, datos: DatosAsignacion): Promise<void> {
  exigirConfigurar(ctx)
  await prisma.$transaction(async (tx) => {
    await bloquearYAutorizar(tx, ctx)

    const curso = await tx.curso.findUnique({
      where: { idCurso: datos.idCurso },
      select: { estatus: true },
    })
    if (!curso || curso.estatus !== 'publicado') throw new ErrorCursoNoEncontrado()

    if (datos.idMembresia) {
      const participantes = await listarParticipantes(ctx.idActividad, tx)
      if (!participantes.some((p) => p.idMembresia === datos.idMembresia)) {
        throw new ErrorValidacion({ idMembresia: 'Elige a un participante de esta actividad.' })
      }
    }

    const actuales = await tx.cursoDeActividad.findMany({
      where: { idActividad: ctx.idActividad },
      select: { idCurso: true, idMembresia: true },
    })
    const paraTodos = actuales.filter((a) => a.idMembresia === null)
    if (paraTodos.some((a) => a.idCurso === datos.idCurso)) {
      throw new ErrorValidacion({
        idCurso: 'Este curso ya está asignado a todo el grupo.',
      })
    }

    if (datos.idMembresia === null) {
      if (paraTodos.length >= MAX_CURSOS_ACTIVIDAD.paraTodos) {
        throw new ErrorValidacion({
          idCurso: `Una actividad asigna como máximo ${MAX_CURSOS_ACTIVIDAD.paraTodos} cursos a todo el grupo.`,
        })
      }
      // Si alguien ya lo tenía asignado en lo individual, pasa a ser del
      // grupo: no se duplica.
      await tx.cursoDeActividad.deleteMany({
        where: { idActividad: ctx.idActividad, idCurso: datos.idCurso },
      })
    } else {
      const suyos = actuales.filter((a) => a.idMembresia === datos.idMembresia)
      if (suyos.some((a) => a.idCurso === datos.idCurso)) {
        throw new ErrorValidacion({ idCurso: 'Este curso ya está asignado a esta persona.' })
      }
      if (suyos.length >= MAX_CURSOS_ACTIVIDAD.porParticipante) {
        throw new ErrorValidacion({
          idCurso: `A una persona se le asignan como máximo ${MAX_CURSOS_ACTIVIDAD.porParticipante} cursos, además de los del grupo.`,
        })
      }
    }

    await tx.cursoDeActividad.create({
      data: {
        idActividad: ctx.idActividad,
        idCurso: datos.idCurso,
        idMembresia: datos.idMembresia,
        requerido: datos.requerido,
      },
    })
  })
}

async function asignacionDeLaActividad(
  tx: Prisma.TransactionClient,
  ctx: ContextoFormacion,
  idAsignacion: string,
) {
  const fila = await tx.cursoDeActividad.findFirst({
    where: { idAsignacion, idActividad: ctx.idActividad },
    select: { idAsignacion: true },
  })
  if (!fila) throw new ErrorAsignacionNoEncontrada()
}

/** Cambia una asignación entre requerida y sugerida. */
export async function cambiarRequerido(
  ctx: ContextoFormacion,
  idAsignacion: string,
  requerido: boolean,
): Promise<void> {
  exigirConfigurar(ctx)
  await prisma.$transaction(async (tx) => {
    await bloquearYAutorizar(tx, ctx)
    await asignacionDeLaActividad(tx, ctx, idAsignacion)
    await tx.cursoDeActividad.update({ where: { idAsignacion }, data: { requerido } })
  })
}

/** Quita una asignación. El progreso de las personas en el curso se queda:
 * es suyo, no de la actividad. */
export async function quitarAsignacion(
  ctx: ContextoFormacion,
  idAsignacion: string,
): Promise<void> {
  exigirConfigurar(ctx)
  await prisma.$transaction(async (tx) => {
    await bloquearYAutorizar(tx, ctx)
    await asignacionDeLaActividad(tx, ctx, idAsignacion)
    await tx.cursoDeActividad.delete({ where: { idAsignacion } })
  })
}
