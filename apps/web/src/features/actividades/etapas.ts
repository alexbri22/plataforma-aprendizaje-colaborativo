import { TAREAS_PROCESO_COLABORATIVO } from './configuracionFunciones'
import { SECCIONES_ESPACIO_EQUIPO, estaHabilitada } from './espacioEquipo'
import type { Actividad, FaseActividad } from './tipos'

// Etapas y subetapas de una actividad (reunión de noviembre): dentro de una
// actividad, el encabezado muestra solo las subetapas de la etapa en curso,
// como pestañas, y la ruta lleva la etapa: /actividades/:id/:etapa/:subetapa.
// Pedir otra etapa redirige a la actual. Función pura para probarla sin
// renderizar.

export type EtapaActividad = 'creacion' | 'supervision' | 'cierre'

export const ETIQUETA_ETAPA: Record<EtapaActividad, string> = {
  creacion: 'Creación',
  supervision: 'Supervisión',
  cierre: 'Cierre',
}

// Para quien participa las etapas se llaman como las vive (propuesta del 21
// de noviembre): se inscribe, desarrolla el proyecto y cierra.
export const ETIQUETA_ETAPA_PARTICIPA: Record<EtapaActividad, string> = {
  creacion: 'Inscripción',
  supervision: 'Desarrollo',
  cierre: 'Cierre',
}

// Archivada no tiene etapa propia: se sigue consultando su cierre.
const ETAPA_POR_FASE: Record<FaseActividad, EtapaActividad> = {
  configuracion: 'creacion',
  inscripcion: 'creacion',
  formacion_equipos: 'creacion',
  desarrollo: 'supervision',
  cierre: 'cierre',
  archivada: 'cierre',
}

export function etapaActual(actividad: Pick<Actividad, 'fase'>): EtapaActividad {
  return ETAPA_POR_FASE[actividad.fase]
}

export const ORDEN_ETAPAS: EtapaActividad[] = ['creacion', 'supervision', 'cierre']

/** Quien participa puede regresar a una etapa que ya pasó (no adelantarse);
 * quien organiza solo abre la etapa en curso. */
export function etapaConsultable(
  actividad: Pick<Actividad, 'fase' | 'rol'>,
  etapa: EtapaActividad,
): boolean {
  const actual = etapaActual(actividad)
  if (etapa === actual) return true
  if (actividad.rol !== 'participante') return false
  return ORDEN_ETAPAS.indexOf(etapa) < ORDEN_ETAPAS.indexOf(actual)
}

export type Subetapa =
  | 'descripcion'
  | 'planeacion'
  | 'inscripcion'
  | 'equipos'
  | 'proyecto'
  | 'proceso'
  | 'evaluacion'
  | 'confirmar'
  | 'reconocimientos'
  | 'calificaciones'
  | 'publicacion'

export interface DefSubetapa {
  clave: Subetapa
  etiqueta: string
  /** Visible pero sin enlace: todavía no se puede abrir (el ritual de
   * reconocimientos cerrado, la calificación deshabilitada). */
  disponible: boolean
}

export interface OpcionesEtapa {
  ritualAbierto: boolean
  /** La última pestaña abierta en esta etapa: con ella abre la actividad. */
  preferida?: Subetapa
}

const CAPACIDADES_PLANIFICAR = ['configurar_funciones', 'ajustar_funciones', 'ajustar_periodos']

export function organizaActividad(actividad: Pick<Actividad, 'rol'>): boolean {
  return actividad.rol !== 'participante'
}

/** Si puede abrir Planeación (configurar o ajustar funciones y periodos). */
export function puedePlanificar(actividad: Pick<Actividad, 'capacidades'>): boolean {
  return Boolean(actividad.capacidades?.some((c) => CAPACIDADES_PLANIFICAR.includes(c)))
}

function sub(clave: Subetapa, etiqueta: string, disponible = true): DefSubetapa {
  return { clave, etiqueta, disponible }
}

/** Las pestañas de una etapa, en orden, según el rol. */
export function subetapasDe(
  actividad: Actividad,
  etapa: EtapaActividad,
  { ritualAbierto }: OpcionesEtapa,
): DefSubetapa[] {
  const calificacion = actividad.configuracion?.calificacion === 'habilitada'

  if (organizaActividad(actividad)) {
    if (etapa === 'creacion') {
      return [
        sub('descripcion', 'Descripción'),
        ...(puedePlanificar(actividad) ? [sub('planeacion', 'Planeación')] : []),
        sub('inscripcion', 'Inscripción'),
        sub('equipos', 'Creación de equipos'),
      ]
    }
    if (etapa === 'supervision') {
      return [
        sub('planeacion', 'De la planeación'),
        sub('equipos', 'De equipos'),
        sub('evaluacion', 'Evaluación y retroalimentación'),
      ]
    }
    return [
      sub('confirmar', 'Confirmar cierre'),
      sub('reconocimientos', 'Otorgar reconocimientos', ritualAbierto),
      sub('calificaciones', 'Calificaciones', calificacion),
      sub('publicacion', 'Publicación de proyectos'),
    ]
  }

  if (etapa === 'creacion') {
    // Quien participa solo elige equipo si la formación es autogestionada.
    const autogestionada = actividad.configuracion?.formacion_equipos !== 'manual'
    return [
      sub('descripcion', 'Descripción'),
      ...(autogestionada ? [sub('equipos', 'Conformación de equipos')] : []),
    ]
  }
  if (etapa === 'supervision') {
    // Proyecto y Proceso son el espacio del propio equipo (menús con sus
    // secciones); las demás pestañas se conservan de antes.
    return [
      ...(rutaProyecto(actividad) ? [sub('proyecto', 'Proyecto')] : []),
      ...(actividad.idMiEquipo ? [sub('proceso', 'Proceso colaborativo')] : []),
      sub('planeacion', 'De la planeación'),
      sub('equipos', 'De equipos'),
      sub('evaluacion', 'Evaluación y retroalimentación'),
    ]
  }
  return [
    // Otorgar reconocimientos solo existe mientras el ritual está abierto.
    ...(ritualAbierto ? [sub('reconocimientos', 'Otorgar reconocimientos')] : []),
    sub('calificaciones', 'Calificaciones', calificacion),
    sub('publicacion', 'Publicación de proyectos'),
  ]
}

/** La pestaña con que abre una etapa: la que tiene algo por hacer. */
export function subetapaInicial(
  actividad: Actividad,
  etapa: EtapaActividad,
  opciones: OpcionesEtapa,
): Subetapa {
  const disponibles = subetapasDe(actividad, etapa, opciones).filter((s) => s.disponible)
  if (opciones.preferida && disponibles.some((s) => s.clave === opciones.preferida)) {
    return opciones.preferida
  }
  if (etapa === 'cierre' && opciones.ritualAbierto) return 'reconocimientos'
  return disponibles[0]?.clave ?? 'descripcion'
}

export function rutaSubetapa(idActividad: string, etapa: EtapaActividad, subetapa: Subetapa) {
  return `/actividades/${idActividad}/${etapa}/${subetapa}`
}

/** La primera sección habilitada del proyecto del propio equipo. */
export function rutaProyecto(actividad: Actividad): string | null {
  if (!actividad.idMiEquipo) return null
  const seccion = SECCIONES_ESPACIO_EQUIPO.find((s) => estaHabilitada(actividad, s))
  return seccion ? `/equipos/${actividad.idMiEquipo}/${seccion}` : null
}

/** El primer aspecto del proceso del propio equipo. */
export function rutaProceso(actividad: Actividad): string | null {
  if (!actividad.idMiEquipo) return null
  return `/equipos/${actividad.idMiEquipo}/proceso/${TAREAS_PROCESO_COLABORATIVO[0].tarea}`
}

/** A dónde lleva cada pestaña. */
export function destinoSubetapa(
  actividad: Actividad,
  etapa: EtapaActividad,
  subetapa: Subetapa,
): string {
  const equipo =
    subetapa === 'proyecto'
      ? rutaProyecto(actividad)
      : subetapa === 'proceso'
        ? rutaProceso(actividad)
        : null
  if (equipo) return equipo
  if (subetapa === 'proyecto' || subetapa === 'proceso') {
    return rutaSubetapa(actividad.id, etapa, 'planeacion')
  }
  return rutaSubetapa(actividad.id, etapa, subetapa)
}

// Ajustes de Creación que quien organiza sigue necesitando en Supervisión
// (ajustar periodos, reasignar integrantes): se abren desde De la planeación
// y De equipos, aunque Creación ya no sea la etapa en curso.
const EXCEPCIONES_SUPERVISION: Subetapa[] = ['planeacion', 'equipos']

export function esAjusteDeCreacion(
  actividad: Actividad,
  etapa: EtapaActividad,
  subetapa: Subetapa,
): boolean {
  return (
    organizaActividad(actividad) &&
    etapa === 'creacion' &&
    etapaActual(actividad) === 'supervision' &&
    EXCEPCIONES_SUPERVISION.includes(subetapa)
  )
}

export type ResolucionSubetapa =
  { tipo: 'mostrar'; etapa: EtapaActividad; subetapa: Subetapa } | { tipo: 'redirigir'; to: string }

function esEtapa(valor: string | undefined): valor is EtapaActividad {
  return valor === 'creacion' || valor === 'supervision' || valor === 'cierre'
}

/** Qué hacer con /actividades/:id/:etapa/:subetapa: mostrarla, o llevar a la
 * etapa en curso (o a la primera pestaña de la etapa, si la subetapa no
 * existe o todavía no se puede abrir). */
export function resolverSubetapa(
  actividad: Actividad,
  etapaPedida: string | undefined,
  subetapaPedida: string | undefined,
  opciones: OpcionesEtapa,
): ResolucionSubetapa {
  const actual = etapaActual(actividad)
  const inicial = () => ({
    tipo: 'redirigir' as const,
    to: destinoSubetapa(actividad, actual, subetapaInicial(actividad, actual, opciones)),
  })

  if (!esEtapa(etapaPedida)) return inicial()

  // Quien participa puede regresar a una etapa que ya pasó.
  const etapa = etapaConsultable(actividad, etapaPedida) ? etapaPedida : actual

  if (etapaPedida !== etapa) {
    const subetapa = subetapaPedida as Subetapa
    if (esAjusteDeCreacion(actividad, etapaPedida, subetapa)) {
      const permitida = subetapasDe(actividad, 'creacion', opciones).some(
        (s) => s.clave === subetapa,
      )
      if (permitida) return { tipo: 'mostrar', etapa: etapaPedida, subetapa }
    }
    return inicial()
  }

  const def = subetapasDe(actividad, etapa, opciones).find((s) => s.clave === subetapaPedida)
  if (!def || !def.disponible) {
    if (etapa === actual) return inicial()
    return {
      tipo: 'redirigir',
      to: destinoSubetapa(actividad, etapa, subetapaInicial(actividad, etapa, opciones)),
    }
  }
  if (def.clave === 'proyecto' || def.clave === 'proceso') {
    return { tipo: 'redirigir', to: destinoSubetapa(actividad, etapa, def.clave) }
  }
  return { tipo: 'mostrar', etapa, subetapa: def.clave }
}

// Etiqueta de las tarjetas de Actividades (propuesta del 21 de noviembre).
// Quien organiza ve la subetapa: en Creación la que corresponde al estado
// real; en Supervisión y Cierre, donde las subetapas ocurren a la vez, la
// última que abrió (o la inicial). Quien participa ve la etapa. El índice
// elige el color: cada subetapa de una etapa tiene el suyo.
const ETIQUETA_SUBETAPA_ORGANIZA: Record<EtapaActividad, Partial<Record<Subetapa, string>>> = {
  creacion: {
    descripcion: 'Descripción',
    planeacion: 'Planeación',
    inscripcion: 'Inscripción',
    equipos: 'Creación de equipos',
  },
  supervision: {
    planeacion: 'De la planeación',
    equipos: 'De equipos',
    evaluacion: 'Evaluación y retroalimentación',
  },
  cierre: {
    confirmar: 'Confirmar cierre',
    reconocimientos: 'Otorgar reconocimientos',
    calificaciones: 'Calificaciones',
    publicacion: 'Publicación de proyectos',
  },
}

const SUBETAPA_POR_FASE_CREACION: Partial<Record<FaseActividad, Subetapa>> = {
  configuracion: 'planeacion',
  inscripcion: 'inscripcion',
  formacion_equipos: 'equipos',
}

const SUBETAPA_INICIAL_TARJETA: Record<EtapaActividad, Subetapa> = {
  creacion: 'descripcion',
  supervision: 'planeacion',
  cierre: 'confirmar',
}

export interface UltimaSubetapa {
  etapa: EtapaActividad
  subetapa: Subetapa
}

export function etiquetaDeTarjeta(
  actividad: Pick<Actividad, 'rol' | 'fase'>,
  ultima: UltimaSubetapa | null,
): { texto: string; indice: number } | null {
  if (actividad.fase === 'archivada') return null
  const etapa = etapaActual(actividad)
  if (!organizaActividad(actividad)) {
    return {
      texto: ETIQUETA_ETAPA_PARTICIPA[etapa],
      indice: ['creacion', 'supervision', 'cierre'].indexOf(etapa),
    }
  }
  const etiquetas = ETIQUETA_SUBETAPA_ORGANIZA[etapa]
  const claves = Object.keys(etiquetas) as Subetapa[]
  // La última pestaña abierta en la etapa en curso, en las tres etapas. Sin
  // ella, en Creación la que corresponde a la fase y en las demás la primera.
  let subetapa: Subetapa
  if (ultima?.etapa === etapa && claves.includes(ultima.subetapa)) {
    subetapa = ultima.subetapa
  } else if (etapa === 'creacion') {
    subetapa = SUBETAPA_POR_FASE_CREACION[actividad.fase] ?? 'descripcion'
  } else {
    subetapa = SUBETAPA_INICIAL_TARJETA[etapa]
  }
  return { texto: etiquetas[subetapa] ?? '', indice: claves.indexOf(subetapa) }
}
