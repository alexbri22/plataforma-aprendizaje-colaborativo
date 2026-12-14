import { TAREAS_PROCESO_COLABORATIVO } from './configuracionFunciones'
import { SECCIONES_ESPACIO_EQUIPO, estaHabilitada } from './espacioEquipo'
import type { Actividad, FaseActividad } from './tipos'

// Etapas y subetapas de una actividad (reunión de noviembre): dentro de una
// actividad, el encabezado muestra la línea de etapas y, debajo, las
// subetapas de la etapa que se está viendo, como pestañas. La ruta lleva la
// etapa: /actividades/:id/:etapa/:subetapa. Todas las etapas se pueden abrir
// (revisión del 30 nov: quien organiza no debe quedar atrapado en la etapa en
// curso); una etapa que todavía no empieza muestra un aviso en lugar de sus
// pantallas. Función pura para probarla sin renderizar.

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

/** Si la etapa todavía no empieza: se puede abrir, pero solo muestra un
 * aviso. */
export function etapaFutura(actividad: Pick<Actividad, 'fase'>, etapa: EtapaActividad): boolean {
  return ORDEN_ETAPAS.indexOf(etapa) > ORDEN_ETAPAS.indexOf(etapaActual(actividad))
}

export type Subetapa =
  | 'descripcion'
  | 'planeacion'
  | 'inscripcion'
  | 'equipos'
  | 'proyecto'
  | 'proceso'
  | 'formacion'
  | 'evaluacion'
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
  // Una función que quien organiza no habilitó no se muestra atenuada: no
  // existe en la interfaz (nucleo §4.3). Solo se atenúa lo que todavía no
  // llega, como Otorgar reconocimientos antes de que abra el cierre.
  const calificacion = actividad.configuracion?.calificacion === 'habilitada'
  const reconocimientos =
    (actividad.configuracion?.insignias ?? 'deshabilitado') !== 'deshabilitado'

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
      // Proyecto y Proceso, como para quien participa, pero de un equipo que
      // se elige con un selector en la pantalla (igual que Evaluación y
      // retroalimentación): sin un espacio de equipo aparte. Ver la lista de
      // equipos e integrantes ya está en Creación de equipos.
      return [
        sub('planeacion', 'Operación de la planeación'),
        ...(proyectoHabilitado(actividad) ? [sub('proyecto', 'Proyecto')] : []),
        sub('proceso', 'Proceso colaborativo'),
        sub('evaluacion', 'Evaluación y retroalimentación'),
      ]
    }
    // Sin Confirmar cierre: para archivar antes basta con acortar los días
    // para reconocer en Planeación.
    return [
      ...(reconocimientos
        ? [sub('reconocimientos', 'Otorgar reconocimientos', ritualAbierto)]
        : []),
      ...(calificacion ? [sub('calificaciones', 'Calificaciones')] : []),
      sub('publicacion', 'Publicación de proyectos'),
    ]
  }

  if (etapa === 'creacion') {
    // Conformación de equipos es también donde se ven los equipos y sus
    // integrantes: siempre está. Elegir equipo depende de las capacidades
    // (solo con formación autogestionada).
    return [sub('descripcion', 'Descripción'), sub('equipos', 'Conformación de equipos')]
  }
  if (etapa === 'supervision') {
    // Proyecto y Proceso son el espacio del propio equipo (menús con sus
    // secciones). Los demás equipos se ven en Conformación de equipos.
    return [
      ...(rutaProyecto(actividad) ? [sub('proyecto', 'Proyecto')] : []),
      ...(actividad.idMiEquipo ? [sub('proceso', 'Proceso colaborativo')] : []),
      // Los cursos que quien organiza le asigna (INT-01). Quien todavía está
      // en Inscripción se entera por el aviso de Descripción.
      sub('formacion', 'Formación'),
      sub('planeacion', 'Operación de la planeación'),
      sub('evaluacion', 'Evaluación y retroalimentación'),
    ]
  }
  return [
    // Otorgar reconocimientos solo existe mientras el ritual está abierto.
    ...(ritualAbierto && reconocimientos
      ? [sub('reconocimientos', 'Otorgar reconocimientos')]
      : []),
    ...(calificacion ? [sub('calificaciones', 'Calificaciones')] : []),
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
  // Con el ritual abierto, reconocer es lo que tiene algo por hacer, siempre
  // que la pestaña exista (los reconocimientos pueden estar deshabilitados).
  if (etapa === 'cierre' && disponibles.some((s) => s.clave === 'reconocimientos')) {
    return 'reconocimientos'
  }
  return disponibles[0]?.clave ?? 'descripcion'
}

export function rutaSubetapa(idActividad: string, etapa: EtapaActividad, subetapa: Subetapa) {
  return `/actividades/${idActividad}/${etapa}/${subetapa}`
}

function proyectoHabilitado(actividad: Actividad): boolean {
  return SECCIONES_ESPACIO_EQUIPO.some((s) => estaHabilitada(actividad, s))
}

/** La primera sección habilitada del proyecto de un equipo: el propio, si no
 * se dice otro. */
export function rutaProyecto(
  actividad: Actividad,
  idEquipo: string | null = actividad.idMiEquipo ?? null,
): string | null {
  if (!idEquipo) return null
  const seccion = SECCIONES_ESPACIO_EQUIPO.find((s) => estaHabilitada(actividad, s))
  return seccion ? `/equipos/${idEquipo}/${seccion}` : null
}

/** El primer aspecto del proceso de un equipo: el propio, si no se dice
 * otro. */
export function rutaProceso(
  actividad: Actividad,
  idEquipo: string | null = actividad.idMiEquipo ?? null,
): string | null {
  if (!idEquipo) return null
  return `/equipos/${idEquipo}/proceso/${TAREAS_PROCESO_COLABORATIVO[0].tarea}`
}

/** A dónde lleva cada pestaña. En una etapa que todavía no empieza, todas
 * llevan a su aviso, también Proyecto y Proceso. */
export function destinoSubetapa(
  actividad: Actividad,
  etapa: EtapaActividad,
  subetapa: Subetapa,
): string {
  if (etapaFutura(actividad, etapa)) return rutaSubetapa(actividad.id, etapa, subetapa)
  // Quien organiza no tiene equipo propio: la pestaña abre la ruta de la
  // etapa, que lleva al último equipo que revisó (o al primero).
  if (organizaActividad(actividad)) return rutaSubetapa(actividad.id, etapa, subetapa)
  const equipo =
    subetapa === 'proyecto'
      ? rutaProyecto(actividad)
      : subetapa === 'proceso'
        ? rutaProceso(actividad)
        : null
  if (equipo) return equipo
  // Formación tiene su propia ruta (también se abre desde Inscripción).
  if (subetapa === 'formacion') return `/actividades/${actividad.id}/formacion`
  if (subetapa === 'proyecto' || subetapa === 'proceso') {
    return rutaSubetapa(actividad.id, etapa, 'planeacion')
  }
  return rutaSubetapa(actividad.id, etapa, subetapa)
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
  const etapa = etapaPedida

  const def = subetapasDe(actividad, etapa, opciones).find((s) => s.clave === subetapaPedida)
  // Una etapa que todavía no empieza muestra su aviso en cualquier pestaña.
  if (def && etapaFutura(actividad, etapa)) return { tipo: 'mostrar', etapa, subetapa: def.clave }
  if (!def || !def.disponible) {
    if (etapa === actual) return inicial()
    return {
      tipo: 'redirigir',
      to: destinoSubetapa(actividad, etapa, subetapaInicial(actividad, etapa, opciones)),
    }
  }
  const deEquipoPropio =
    (def.clave === 'proyecto' || def.clave === 'proceso') && !organizaActividad(actividad)
  if (deEquipoPropio || def.clave === 'formacion') {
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
    planeacion: 'Operación de la planeación',
    proyecto: 'Proyecto',
    proceso: 'Proceso colaborativo',
    evaluacion: 'Evaluación y retroalimentación',
  },
  cierre: {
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
  cierre: 'publicacion',
}

export interface UltimaSubetapa {
  etapa: EtapaActividad
  subetapa: Subetapa
}

export function etiquetaDeTarjeta(
  actividad: Pick<Actividad, 'rol' | 'fase'>,
  ultima: UltimaSubetapa | null,
  /** Antepone la etapa ("Cierre · Publicación de proyectos"): en la vista
   * general de Actividades, donde se mezclan las tres. En Creación,
   * Supervisión y Cierre la etapa ya la dice la barra lateral. */
  conEtapa = false,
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
  const nombre = etiquetas[subetapa] ?? ''
  return {
    texto: conEtapa ? `${ETIQUETA_ETAPA[etapa]} · ${nombre}` : nombre,
    indice: claves.indexOf(subetapa),
  }
}
