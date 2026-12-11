import { bitacoraHabilitada } from '@plataforma/shared'
import type { Equipo } from '@plataforma/shared'
import {
  SECCIONES_ESPACIO_EQUIPO,
  TAREAS_PROCESO_COLABORATIVO,
  bitacoraPropiaHabilitada,
  ETIQUETA_ETAPA_PARTICIPA,
  ORDEN_ETAPAS,
  consultaDeActividad,
  destinoSubetapa,
  ETIQUETA_ETAPA,
  etapaFutura,
  estaHabilitada,
  etapaActual,
  formatearFecha,
  organizaActividad,
  subetapaInicial,
  subetapasDe,
  type Actividad,
  type ConsultaActividades,
  type EtapaActividad,
  type Subetapa,
} from '../../features/actividades'
import type { PasoEtapa, PestanaNav } from '../ui'

/** La pantalla de la actividad que se está viendo: decide qué pestaña queda
 * marcada. */
export type SeccionActividad =
  | 'resumen'
  | 'planificar'
  | 'inscripcion'
  | 'conformacion'
  | 'operacion'
  | 'participantes'
  | 'proceso'
  | 'calificaciones'
  | 'evaluacion'
  | 'publicacion'
  | 'resultados'
  | 'reconocer'
  | 'insignias'
  | 'metas'
  | 'planeacion'
  | 'avances'
  | 'recursos'
  | 'producto'
  | 'bitacora'
  | 'bitacoras'
  | 'bitacora-integrante'
  // Formación de la actividad (INT-01, incremento 7 de Formación).
  | 'formacion'

/** Dónde está la persona: dentro de una actividad, o dentro de un equipo
 * (que cuelga de una actividad). */
export type ContextoNav =
  | {
      idActividad: string
      seccion: SeccionActividad
      /** La pestaña que marca, cuando la pantalla no la dice por su sección
       * (el aviso de una etapa que todavía no empieza). */
      pestana?: [EtapaActividad, Subetapa]
    }
  | { idEquipo: string; seccion: SeccionActividad; idMembresia?: string; aspecto?: string }

export interface DestinoVolver {
  etiqueta: string
  to: string
}

/** Quien organiza, en Proyecto o Proceso: el equipo que revisa, y a dónde
 * lleva elegir cada uno (la misma sección, en el otro equipo). */
export interface SelectorEquipo {
  idActual: string
  opciones: { id: string; nombre: string; to: string }[]
}

export interface NavActividad {
  /** El rol en la actividad. */
  rama: 'organizo' | 'participo'
  nombreActividad: string
  /** La consulta de la barra lateral que queda marcada (Supervisión...). */
  consulta: Exclude<ConsultaActividades, 'todas'>
  /** Debajo del nombre: participantes (o quién organiza, y su equipo) y
   * fecha de cierre. */
  subtitulos: string[]
  /** Las subetapas de la etapa que se está viendo (la actual, o una pasada
   * para quien participa). */
  pestanas: PestanaNav[]
  /** Las tres etapas en orden, todas con enlace; una que todavía no
   * empieza muestra un aviso en lugar de sus pantallas. */
  etapas?: PasoEtapa[]
  /** La pestaña de la etapa en curso que se está viendo, para recordarla. */
  marcada?: { etapa: EtapaActividad; subetapa: Subetapa }
  selectorEquipo?: SelectorEquipo
}

interface Datos {
  actividad: Actividad
  /** El equipo que se está viendo, si se está dentro de uno. */
  equipo?: Equipo
  /** El equipo propio de quien participa (puede ser el mismo que `equipo`). */
  miEquipo?: Equipo
  /** Quien organiza: los equipos de la actividad, para el selector. */
  equipos?: Pick<Equipo, 'id' | 'nombre'>[]
  /** Quien organiza: el equipo al que llevan Proyecto y Proceso (el que ve,
   * el último que revisó o el primero). */
  idEquipoSupervisado?: string | null
  ritual?: { abierto: boolean; aplicados: boolean }
  contexto: ContextoNav
  /** Cursos que le asignaron a quien participa y que todavía no ve
   * (Formación, INT-01): una notificación que se apaga al entrar a verlos.
   * Sin el dato, no hay aviso. */
  cursosNuevos?: number
}

// Qué pestaña corresponde a cada pantalla. Las del espacio de un equipo se
// resuelven aparte (Proyecto, Proceso o Equipos).
const SUBETAPA_POR_SECCION: Partial<Record<SeccionActividad, [EtapaActividad, Subetapa]>> = {
  resumen: ['creacion', 'descripcion'],
  planificar: ['creacion', 'planeacion'],
  inscripcion: ['creacion', 'inscripcion'],
  conformacion: ['creacion', 'equipos'],
  operacion: ['supervision', 'planeacion'],
  evaluacion: ['supervision', 'evaluacion'],
  reconocer: ['cierre', 'reconocimientos'],
  insignias: ['cierre', 'reconocimientos'],
  participantes: ['cierre', 'reconocimientos'],
  calificaciones: ['cierre', 'calificaciones'],
  resultados: ['cierre', 'calificaciones'],
  publicacion: ['cierre', 'publicacion'],
}

const SECCIONES_PROCESO: SeccionActividad[] = [
  'proceso',
  'bitacora',
  'bitacoras',
  'bitacora-integrante',
]

const ETIQUETAS_SECCION_EQUIPO = {
  metas: 'Metas',
  planeacion: 'Planeación',
  avances: 'Avances',
  recursos: 'Materiales',
  producto: 'Producto',
} as const

function fechaDeCierre(actividad: Actividad): string | null {
  if (!actividad.fechaTermino) return null
  const verbo = actividad.fase === 'cierre' || actividad.fase === 'archivada' ? 'Cerró' : 'Cierra'
  return `${verbo} el ${formatearFecha(actividad.fechaTermino)}`
}

function participantes(n: number): string {
  return `${n} ${n === 1 ? 'participante' : 'participantes'}`
}

// Proyecto colaborativo: lo que el equipo produce. Una sección deshabilitada
// no existe en la interfaz (nucleo §4.3); la actual, si se llegó por URL
// directa, sigue visible para que la pantalla explique por qué no hay nada.
function seccionesProyecto(
  actividad: Actividad,
  idEquipo: string,
  seccion: SeccionActividad | null,
): PestanaNav[] {
  return SECCIONES_ESPACIO_EQUIPO.filter((s) => s === seccion || estaHabilitada(actividad, s)).map(
    (s) => ({
      clave: s,
      etiqueta: ETIQUETAS_SECCION_EQUIPO[s],
      to: `/equipos/${idEquipo}/${s}`,
      activo: s === seccion,
    }),
  )
}

// Proceso colaborativo: los cinco aspectos (las mismas tareas que se
// planifican en Planeación) y la bitácora, que es parte del proceso.
function seccionesProceso(
  idEquipo: string,
  aspecto: string | null,
  bitacora: PestanaNav | null,
): PestanaNav[] {
  return [
    ...TAREAS_PROCESO_COLABORATIVO.map(({ tarea, etiqueta }) => ({
      clave: tarea,
      etiqueta,
      to: `/equipos/${idEquipo}/proceso/${tarea}`,
      activo: tarea === aspecto,
    })),
    ...(bitacora ? [bitacora] : []),
  ]
}

// La misma pantalla en otro equipo, para el selector de quien organiza. La
// bitácora de una persona no existe en el otro equipo: lleva a sus bitácoras.
function mismaSeccionEn(
  idEquipo: string,
  seccion: SeccionActividad,
  aspecto: string | null,
): string {
  if (seccion === 'bitacoras' || seccion === 'bitacora-integrante') {
    return `/equipos/${idEquipo}/bitacoras`
  }
  if (seccion === 'proceso') {
    return `/equipos/${idEquipo}/proceso/${aspecto ?? TAREAS_PROCESO_COLABORATIVO[0].tarea}`
  }
  return `/equipos/${idEquipo}/${seccion}`
}

// Dentro de una actividad la barra lateral ya no cambia (propuesta del 21 de
// noviembre): el encabezado muestra el nombre de la actividad y las
// subetapas de la etapa en curso como pestañas. Proyecto y Proceso
// colaborativo son menús con las secciones de un equipo: el propio para
// quien participa, el que se elige con el selector para quien organiza.
// Función pura para poder probarla sin renderizar.
function estadoEtapa(etapa: EtapaActividad, actual: EtapaActividad): PasoEtapa['estado'] {
  const diferencia = ORDEN_ETAPAS.indexOf(etapa) - ORDEN_ETAPAS.indexOf(actual)
  return diferencia < 0 ? 'completada' : diferencia === 0 ? 'actual' : 'futura'
}

export function construirNavActividad({
  actividad,
  equipo,
  miEquipo,
  equipos = [],
  idEquipoSupervisado = null,
  ritual,
  contexto,
  cursosNuevos = 0,
}: Datos): NavActividad {
  const { seccion } = contexto
  const organiza = organizaActividad(actividad)
  const actual = etapaActual(actividad)
  const opciones = { ritualAbierto: Boolean(ritual?.abierto) }
  const idEquipoAbierto = 'idEquipo' in contexto ? contexto.idEquipo : null
  const nombreIntegrante =
    'idEquipo' in contexto && seccion === 'bitacora-integrante'
      ? equipo?.integrantes.find((i) => i.idMembresia === contexto.idMembresia)?.nombre
      : undefined
  const aspecto =
    'idEquipo' in contexto && seccion === 'proceso' ? (contexto.aspecto ?? null) : null
  const idMiEquipo = actividad.idMiEquipo ?? null
  const enMiEquipo = !organiza && idEquipoAbierto !== null && idEquipoAbierto === idMiEquipo
  const enProceso = SECCIONES_PROCESO.includes(seccion)
  // El equipo cuyas secciones van en los menús Proyecto y Proceso.
  const idEquipoMenus = organiza ? (idEquipoAbierto ?? idEquipoSupervisado) : idMiEquipo
  const enEquipoMenus = organiza ? idEquipoAbierto !== null : enMiEquipo

  // La pestaña marcada: dentro de un equipo (el propio, o cualquiera para
  // quien organiza), Proyecto o Proceso.
  // Formación es una pestaña de Desarrollo, pero quien participa también la
  // abre desde Inscripción (el aviso de Descripción): ahí no marca nada, para
  // no mostrar las pestañas de una etapa que todavía no empieza.
  const formacion: [EtapaActividad, Subetapa] | undefined =
    seccion === 'formacion' && !organiza && actual !== 'creacion'
      ? ['supervision', 'formacion']
      : undefined
  const marcada: [EtapaActividad, Subetapa] | undefined = idEquipoAbierto
    ? enEquipoMenus
      ? ['supervision', enProceso ? 'proceso' : 'proyecto']
      : undefined
    : (('pestana' in contexto ? contexto.pestana : undefined) ??
      formacion ??
      SUBETAPA_POR_SECCION[seccion])
  // Cualquier etapa se puede estar viendo: la línea de etapas lleva a todas.
  const etapaVista = marcada ? marcada[0] : actual
  const futura = etapaFutura(actividad, etapaVista)
  const esMarcada = (etapa: EtapaActividad, clave: Subetapa) =>
    marcada?.[0] === etapa && marcada[1] === clave

  const bitacoraPropia =
    idMiEquipo && bitacoraPropiaHabilitada(actividad)
      ? {
          clave: 'bitacora',
          etiqueta: 'Mi bitácora',
          to: `/equipos/${idMiEquipo}/bitacora`,
          activo: enMiEquipo && seccion === 'bitacora',
        }
      : null

  // Quien organiza lee las bitácoras de los integrantes del equipo.
  const bitacorasDe = (idEquipo: string): PestanaNav | null =>
    bitacoraHabilitada(actividad.configuracion?.bitacora_individual)
      ? {
          clave: 'bitacoras',
          etiqueta: 'Bitácoras',
          to: `/equipos/${idEquipo}/bitacoras`,
          activo: seccion === 'bitacoras' || seccion === 'bitacora-integrante',
          // En la bitácora de una persona, el menú dice de quién es: la
          // pantalla ya no repite el nombre en un título propio.
          etiquetaActual: nombreIntegrante ? `Bitácora de ${nombreIntegrante}` : undefined,
        }
      : null

  const pestanas: PestanaNav[] = subetapasDe(actividad, etapaVista, opciones).map((s) => {
    const pestana: PestanaNav = {
      clave: s.clave,
      etiqueta: s.etiqueta,
      // En una etapa que todavía no empieza se ven sus pestañas, todas
      // deshabilitadas: no hay nada que abrir todavía, solo el aviso.
      to: s.disponible && !futura ? destinoSubetapa(actividad, etapaVista, s.clave) : undefined,
      activo: !futura && esMarcada(etapaVista, s.clave),
    }
    // En una etapa que todavía no empieza no hay secciones que abrir.
    if (futura) return pestana
    if (s.clave === 'formacion' && cursosNuevos > 0) {
      pestana.aviso = `${cursosNuevos} ${cursosNuevos === 1 ? 'curso nuevo' : 'cursos nuevos'} sin ver`
    }
    if (idEquipoMenus && s.clave === 'proyecto') {
      pestana.menu = seccionesProyecto(actividad, idEquipoMenus, enEquipoMenus ? seccion : null)
    }
    if (idEquipoMenus && s.clave === 'proceso') {
      pestana.menu = seccionesProceso(
        idEquipoMenus,
        enEquipoMenus ? aspecto : null,
        organiza ? bitacorasDe(idEquipoMenus) : bitacoraPropia,
      )
    }
    return pestana
  })

  const selectorEquipo: SelectorEquipo | undefined =
    organiza && idEquipoAbierto
      ? {
          idActual: idEquipoAbierto,
          opciones: equipos.map((e) => ({
            id: e.id,
            nombre: e.nombre,
            to: mismaSeccionEn(e.id, seccion, aspecto),
          })),
        }
      : undefined

  const cierre = fechaDeCierre(actividad)
  const quien = organiza
    ? participantes(actividad.numParticipantes)
    : actividad.nombreOrganizador
      ? `Organiza ${actividad.nombreOrganizador}`
      : null
  const nombreMiEquipo = !organiza && miEquipo ? `Equipo ${miEquipo.nombre}` : null

  return {
    rama: organiza ? 'organizo' : 'participo',
    nombreActividad: actividad.nombre,
    consulta: consultaDeActividad(actividad),
    subtitulos: [quien, nombreMiEquipo, cierre].filter((s): s is string => Boolean(s)),
    pestanas,
    // Para todos (revisión del 30 nov): quien organiza también regresa a
    // Creación o se asoma a Cierre desde aquí.
    etapas: ORDEN_ETAPAS.map((etapa) => ({
      clave: etapa,
      etiqueta: (organiza ? ETIQUETA_ETAPA : ETIQUETA_ETAPA_PARTICIPA)[etapa],
      estado: estadoEtapa(etapa, actual),
      to: destinoSubetapa(actividad, etapa, subetapaInicial(actividad, etapa, opciones)),
      vista: etapa === etapaVista,
    })),
    marcada:
      marcada && marcada[0] === actual ? { etapa: marcada[0], subetapa: marcada[1] } : undefined,
    selectorEquipo,
  }
}
