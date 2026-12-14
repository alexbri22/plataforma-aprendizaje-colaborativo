import { PERIODICIDADES, type Periodicidad } from './actividades.js'
import { LIMITE_PERIODOS, generarPeriodos } from './periodos.js'

/*
 * Las fechas de la actividad (inicio, término, límite de inscripción y días
 * para reconocer) ya no se capturan al crearla: nacen con valores por defecto
 * y se ajustan en Planeación (propuesta de pantallas del 21 nov). Aquí viven
 * los valores por defecto y la regla para moverlas, compartidos por la API,
 * que la aplica, y por la pantalla, que la anticipa junto a cada campo.
 *
 * Todas las fechas son de calendario, YYYY-MM-DD: se comparan como texto.
 */

export interface FechasActividad {
  fechaInicio: string
  fechaTermino: string
  fechaLimiteInscripcion: string
  plazoCierreDias: number
}

export type CampoFecha = keyof FechasActividad

/** Fases de la actividad, en el orden en que ocurren. */
type Fase = 'configuracion' | 'inscripcion' | 'formacion_equipos' | 'desarrollo' | 'cierre'

const DIA_MS = 24 * 60 * 60 * 1000

export function sumarDiasCalendario(fecha: string, dias: number): string {
  return new Date(new Date(`${fecha}T00:00:00.000Z`).getTime() + dias * DIA_MS)
    .toISOString()
    .slice(0, 10)
}

/** Una semana para inscribirse, cuatro de trabajo en equipo desde el día
 * siguiente y una para reconocer. Son un punto de partida razonable para una
 * clase; quien organiza las ajusta en Planeación. */
export const DIAS_POR_DEFECTO = {
  inscripcion: 7,
  trabajo: 28,
  cierre: 7,
} as const

/** Cuántos equipos sugiere Co3 si quien organiza no lo cambia. */
export const EQUIPOS_ESPERADOS_POR_DEFECTO = 4

export function fechasPorDefecto(hoy: string): FechasActividad {
  const fechaLimiteInscripcion = sumarDiasCalendario(hoy, DIAS_POR_DEFECTO.inscripcion)
  const fechaInicio = sumarDiasCalendario(fechaLimiteInscripcion, 1)
  return {
    fechaLimiteInscripcion,
    fechaInicio,
    fechaTermino: sumarDiasCalendario(fechaInicio, DIAS_POR_DEFECTO.trabajo - 1),
    plazoCierreDias: DIAS_POR_DEFECTO.cierre,
  }
}

// Hasta qué fase puede moverse cada fecha: la de una etapa que ya empezó o
// terminó se queda, porque lo que pasó ya se rigió por ella.
//  - La inscripción termina al cerrarse (a mano o por fecha).
//  - El inicio del trabajo en equipo, al empezar el desarrollo; si los
//    equipos se formaron antes de la fecha, se puede mover hasta que llegue
//    (sin eso el término, que debe ser posterior, no podría adelantarse).
//  - El término, al empezar el cierre.
//  - Los días para reconocer se pueden alargar o acortar durante el cierre.
const FASES_POR_CAMPO: Readonly<Record<CampoFecha, readonly Fase[]>> = {
  fechaLimiteInscripcion: ['configuracion', 'inscripcion'],
  fechaInicio: ['configuracion', 'inscripcion', 'formacion_equipos'],
  fechaTermino: ['configuracion', 'inscripcion', 'formacion_equipos', 'desarrollo'],
  plazoCierreDias: ['configuracion', 'inscripcion', 'formacion_equipos', 'desarrollo', 'cierre'],
}

export function campoFechaEditable(
  campo: CampoFecha,
  fase: string,
  /** Las fechas actuales y hoy: con ellas, el inicio que todavía no llega
   * se puede mover en desarrollo. */
  contexto?: { actuales: FechasActividad; hoy: string },
): boolean {
  if ((FASES_POR_CAMPO[campo] as readonly string[]).includes(fase)) return true
  return (
    campo === 'fechaInicio' &&
    fase === 'desarrollo' &&
    contexto !== undefined &&
    contexto.actuales.fechaInicio > contexto.hoy
  )
}

const MOTIVO_ETAPA_PASADA: Readonly<Record<CampoFecha, string>> = {
  fechaLimiteInscripcion: 'La inscripción ya cerró.',
  fechaInicio: 'El trabajo en equipo ya empezó.',
  fechaTermino: 'La actividad ya está en cierre.',
  plazoCierreDias: 'La actividad ya terminó.',
}

/** Por qué no se puede mover esa fecha en esta fase, o null si se puede. */
export function motivoCampoFechaBloqueado(
  campo: CampoFecha,
  fase: string,
  contexto?: { actuales: FechasActividad; hoy: string },
): string | null {
  return campoFechaEditable(campo, fase, contexto) ? null : MOTIVO_ETAPA_PASADA[campo]
}

/**
 * Valida un cambio de fechas contra las actuales. Devuelve un mensaje por
 * campo con problema; vacío si el cambio procede. Solo se revisan los campos
 * que cambian, pero el orden entre fechas se evalúa sobre el resultado: si
 * mover el término lo deja antes del inicio, el error va en el término.
 */
export function validarCambioDeFechas(
  actuales: FechasActividad,
  cambios: Partial<FechasActividad>,
  fase: string,
  hoy: string,
): Partial<Record<CampoFecha, string>> {
  const errores: Partial<Record<CampoFecha, string>> = {}
  const nuevas = { ...actuales, ...cambios }
  const cambia = (campo: CampoFecha) =>
    cambios[campo] !== undefined && cambios[campo] !== actuales[campo]

  for (const campo of Object.keys(FASES_POR_CAMPO) as CampoFecha[]) {
    if (!cambia(campo)) continue
    const bloqueado = motivoCampoFechaBloqueado(campo, fase, { actuales, hoy })
    if (bloqueado) errores[campo] = bloqueado
  }

  if (cambia('plazoCierreDias') && !errores.plazoCierreDias) {
    const dias = nuevas.plazoCierreDias
    if (!Number.isInteger(dias) || dias <= 0) {
      errores.plazoCierreDias = 'Debe ser un número entero mayor a cero.'
    } else if (sumarDiasCalendario(nuevas.fechaTermino, dias) < hoy) {
      errores.plazoCierreDias = 'El periodo para reconocer terminaría antes de hoy.'
    }
  }

  for (const campo of ['fechaLimiteInscripcion', 'fechaInicio', 'fechaTermino'] as const) {
    if (cambia(campo) && !errores[campo] && nuevas[campo] < hoy) {
      errores[campo] = 'No puede ser anterior a hoy.'
    }
  }

  if (nuevas.fechaTermino <= nuevas.fechaInicio) {
    const campo = cambia('fechaTermino') ? 'fechaTermino' : 'fechaInicio'
    errores[campo] ??=
      campo === 'fechaTermino'
        ? 'Debe ser posterior a la fecha de inicio.'
        : 'Debe ser anterior a la fecha de término.'
  }
  // Inscribirse después del término dejaría a esa persona sin trabajo en
  // equipo ni cierre.
  if (nuevas.fechaLimiteInscripcion >= nuevas.fechaTermino) {
    const campo = cambia('fechaLimiteInscripcion') ? 'fechaLimiteInscripcion' : 'fechaTermino'
    errores[campo] ??=
      campo === 'fechaLimiteInscripcion'
        ? 'Debe ser anterior a la fecha de término.'
        : 'Debe ser posterior a la fecha límite de inscripción.'
  }

  return errores
}

/**
 * La periodicidad con la que se generó exactamente un calendario entre esas
 * fechas de inicio y término, o null si no coincide con ninguna (se ajustó a
 * mano, o se generó con otras fechas). Sirve para decidir si un calendario
 * puede recalcularse al mover las fechas sin perder ajustes: solo los que
 * siguen tal como se generaron.
 */
export function periodicidadGenerada(
  periodos: readonly { inicio: string; fin?: string }[],
  fechaInicio: string,
  fechaTermino: string,
): Periodicidad | null {
  // De la más amplia a la más corta: en una actividad breve, mensual y
  // quincenal pueden dar el mismo único periodo, y debe conservarse la más
  // amplia (mismo criterio que periodicidadDeAspecto en el cliente).
  return periodicidadesQueGeneran(periodos, fechaInicio, fechaTermino)[0] ?? null
}

// Todas las periodicidades que generan exactamente ese calendario, de la más
// amplia a la más corta. El fin se compara solo si se conoce (los periodos de
// avances lo tienen; las aplicaciones de un instrumento, solo su fecha).
function periodicidadesQueGeneran(
  periodos: readonly { inicio: string; fin?: string }[],
  fechaInicio: string,
  fechaTermino: string,
): Periodicidad[] {
  if (periodos.length === 0) return []
  const inicio = new Date(`${fechaInicio}T00:00:00.000Z`)
  const termino = new Date(`${fechaTermino}T00:00:00.000Z`)
  const texto = (fecha: Date) => fecha.toISOString().slice(0, 10)
  return [...PERIODICIDADES].reverse().filter((periodicidad) => {
    const generados = generarPeriodos(inicio, termino, periodicidad)
    return (
      generados.length === periodos.length &&
      generados.every(
        (g, i) =>
          texto(g.fechaInicio) === periodos[i].inicio &&
          (periodos[i].fin === undefined || texto(g.fechaFin) === periodos[i].fin),
      )
    )
  })
}

export interface EntradaCalendario {
  orden: number
  inicio: string
  fin?: string
  /** Ya empezó o tiene entregas: sus fechas no pueden cambiar. */
  fijo: boolean
}

export interface PeriodoRecalculado {
  orden: number
  inicio: string
  fin: string
}

/**
 * Al mover el inicio o el término de la actividad, el calendario de un
 * elemento (o las aplicaciones de un instrumento) se vuelve a generar con la
 * misma periodicidad entre las fechas nuevas, siempre que siga tal como se
 * generó y que nada de lo que ya empezó o tiene entregas cambie de fecha.
 * Devuelve el calendario nuevo, que quien llama aplica por orden (para
 * conservar los identificadores de lo que ya existe), o null si debe
 * quedarse como está.
 */
export function recalcularCalendario(
  actuales: readonly EntradaCalendario[],
  anteriores: { fechaInicio: string; fechaTermino: string },
  nuevas: { fechaInicio: string; fechaTermino: string },
): PeriodoRecalculado[] | null {
  const ordenados = [...actuales].sort((a, b) => a.orden - b.orden)
  const candidatas = periodicidadesQueGeneran(
    ordenados,
    anteriores.fechaInicio,
    anteriores.fechaTermino,
  )
  if (candidatas.length === 0) return null

  const texto = (fecha: Date) => fecha.toISOString().slice(0, 10)
  const [generados, ...otras] = candidatas.map((periodicidad) =>
    generarPeriodos(
      new Date(`${nuevas.fechaInicio}T00:00:00.000Z`),
      new Date(`${nuevas.fechaTermino}T00:00:00.000Z`),
      periodicidad,
    ).map((p) => ({ orden: p.orden, inicio: texto(p.fechaInicio), fin: texto(p.fechaFin) })),
  )
  // Un calendario corto puede venir de más de una periodicidad (un solo
  // periodo semanal es también uno mensual). La API no guarda cuál se eligió:
  // si entre las fechas nuevas darían calendarios distintos, no se adivina.
  const ambiguo = otras.some(
    (otra) =>
      otra.length !== generados.length ||
      otra.some((p, i) => p.inicio !== generados[i].inicio || p.fin !== generados[i].fin),
  )
  // generarPeriodos se detiene al pasar el límite: un resultado más largo está
  // truncado, no completo.
  if (ambiguo || generados.length > LIMITE_PERIODOS) return null

  // generarPeriodos numera desde 1; el calendario guardado puede empezar en
  // 0 o en 1, así que se compara por posición.
  const base = ordenados[0].orden
  const nuevos = generados.map((p, i) => ({ ...p, orden: base + i }))
  const respetaLoFijo = ordenados.every((actual, i) => {
    if (!actual.fijo) return true
    return nuevos[i] !== undefined && nuevos[i].inicio === actual.inicio
  })
  return respetaLoFijo ? nuevos : null
}
