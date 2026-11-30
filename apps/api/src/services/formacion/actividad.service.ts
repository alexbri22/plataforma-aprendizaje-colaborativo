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
  exigirAccion,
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
 * Concurrencia: todas las escrituras de una misma actividad se forman detrás
 * de un candado consultivo por actividad (es el único que piden), para que
 * dos asignaciones a la vez no repitan un curso ni pasen el límite.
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
  /** Solo para quien organiza: quién lo terminó, sin más detalle. */
  avance?: { idMembresia: string; nombre: string; fechaFinalizacion: string | null }[]
}

export interface FormacionDeActividad {
  vista: 'organiza' | 'participa'
  /** Si quien consulta puede asignar, cambiar o quitar cursos ahora. */
  puedeConfigurar: boolean
  asignaciones: CursoAsignado[]
  /** Solo para quien organiza: a quién se le puede asignar un curso. */
  participantes?: { idMembresia: string; nombre: string }[]
}

async function bloquearActividad(tx: Prisma.TransactionClient, idActividad: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`formacion-actividad:${idActividad}`}))`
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
export async function asignarCurso(ctx: ContextoFormacion, datos: DatosAsignacion): Promise<void> {
  exigirConfigurar(ctx)
  await prisma.$transaction(async (tx) => {
    await bloquearActividad(tx, ctx.idActividad)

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
    await bloquearActividad(tx, ctx.idActividad)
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
    await bloquearActividad(tx, ctx.idActividad)
    await asignacionDeLaActividad(tx, ctx, idAsignacion)
    await tx.cursoDeActividad.delete({ where: { idAsignacion } })
  })
}
