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
  rutaSubetapa,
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
  | 'cierre'
  | 'conformacion'
  | 'operacion'
  | 'equipos'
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

/** El equipo que se revisa (quien organiza, o quien participa mirando otro
 * equipo): su nombre y los menús con sus secciones, bajo las pestañas de la
 * actividad. El propio equipo de quien participa no lo usa: sus menús son
 * pestañas de la actividad. */
export interface NavEquipo {
  nombre: string
  volver: DestinoVolver
  /** Proyecto y, para quien organiza, Proceso colaborativo (con Bitácoras). */
  menus: PestanaNav[]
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
  equipo?: NavEquipo
  /** Formación de la actividad (INT-01): los cursos asignados. */
  formacion: EnlaceFormacion
}

/** Formación no es de ninguna etapa: se asignan y se toman cursos desde que
 * alguien se une hasta el cierre, y ninguno bloquea nada. Por eso va junto al
 * nombre de la actividad y no entre las pestañas, que cambian con la etapa;
 * dentro de una quedaría oculta justo cuando sirve (quien acaba de unirse no
 * se enteraría de un curso requerido). */
export interface EnlaceFormacion {
  to: string
  activo: boolean
  /** Un pendiente: el punto lo acompaña y este texto lo explica a quien usa
   * lector de pantalla ("2 cursos nuevos sin ver"). Solo quien participa. */
  aviso?: string
}

interface Datos {
  actividad: Actividad
  /** El equipo que se está viendo, si se está dentro de uno. */
  equipo?: Equipo
  /** El equipo propio de quien participa (puede ser el mismo que `equipo`). */
  miEquipo?: Equipo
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
  equipos: ['supervision', 'equipos'],
  evaluacion: ['supervision', 'evaluacion'],
  cierre: ['cierre', 'confirmar'],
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

// Dentro de una actividad la barra lateral ya no cambia (propuesta del 21 de
// noviembre): el encabezado muestra el nombre de la actividad y las
// subetapas de la etapa en curso como pestañas. El espacio de equipo se
// recorre con dos menús, Proyecto y Proceso colaborativo. Función pura para
// poder probarla sin renderizar.
function estadoEtapa(etapa: EtapaActividad, actual: EtapaActividad): PasoEtapa['estado'] {
  const diferencia = ORDEN_ETAPAS.indexOf(etapa) - ORDEN_ETAPAS.indexOf(actual)
  return diferencia < 0 ? 'completada' : diferencia === 0 ? 'actual' : 'futura'
}

export function construirNavActividad({
  actividad,
  equipo,
  miEquipo,
  ritual,
  contexto,
  cursosNuevos = 0,
}: Datos): NavActividad {
  const { seccion } = contexto
  const id = actividad.id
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

  // La pestaña marcada: en el propio equipo, Proyecto o Proceso; en
  // cualquier otro equipo, Equipos.
  const marcada: [EtapaActividad, Subetapa] | undefined = idEquipoAbierto
    ? ['supervision', enMiEquipo ? (enProceso ? 'proceso' : 'proyecto') : 'equipos']
    : (('pestana' in contexto ? contexto.pestana : undefined) ?? SUBETAPA_POR_SECCION[seccion])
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
    if (idMiEquipo && s.clave === 'proyecto') {
      pestana.menu = seccionesProyecto(actividad, idMiEquipo, enMiEquipo ? seccion : null)
    }
    if (idMiEquipo && s.clave === 'proceso') {
      pestana.menu = seccionesProceso(idMiEquipo, enMiEquipo ? aspecto : null, bitacoraPropia)
    }
    return pestana
  })

  let navEquipo: NavEquipo | undefined
  if (idEquipoAbierto && !enMiEquipo) {
    const menus: PestanaNav[] = [
      {
        clave: 'proyecto',
        etiqueta: 'Proyecto',
        activo: !enProceso,
        menu: seccionesProyecto(actividad, idEquipoAbierto, seccion),
      },
    ]
    // Quien participa, en otro equipo, solo ve lo que el equipo produce.
    if (organiza) {
      const bitacoras = bitacoraHabilitada(actividad.configuracion?.bitacora_individual)
        ? {
            clave: 'bitacoras',
            etiqueta: 'Bitácoras',
            to: `/equipos/${idEquipoAbierto}/bitacoras`,
            activo: seccion === 'bitacoras' || seccion === 'bitacora-integrante',
            // En la bitácora de una persona, el menú dice de quién es: la
            // pantalla ya no repite el nombre en un título propio.
            etiquetaActual: nombreIntegrante ? `Bitácora de ${nombreIntegrante}` : undefined,
          }
        : null
      menus.push({
        clave: 'proceso',
        etiqueta: 'Proceso colaborativo',
        activo: enProceso,
        menu: seccionesProceso(idEquipoAbierto, aspecto, bitacoras),
      })
    }
    navEquipo = {
      nombre: equipo?.nombre ?? 'Equipo',
      volver: { etiqueta: 'Equipos', to: rutaSubetapa(id, 'supervision', 'equipos') },
      menus,
    }
  }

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
    equipo: navEquipo,
    formacion: {
      to: `/actividades/${id}/formacion`,
      activo: seccion === 'formacion',
      ...(!organiza && cursosNuevos > 0
        ? {
            aviso: `${cursosNuevos} ${cursosNuevos === 1 ? 'curso nuevo' : 'cursos nuevos'} sin ver`,
          }
        : {}),
    },
  }
}
