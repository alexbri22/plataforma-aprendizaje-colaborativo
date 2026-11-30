export { PantallaMisActividades } from './PantallaMisActividades'
export { PantallaCrearActividad } from './PantallaCrearActividad'
export { PantallaResumenActividad } from './PantallaResumenActividad'
export { PantallaConfirmarCierre } from './PantallaConfirmarCierre'
export { PantallaInscripcion } from './PantallaInscripcion'
export { PantallaConfiguracion } from './PantallaConfiguracion'
export { PantallaOperacion } from './PantallaOperacion'
export { PantallaUnirseConClave } from './PantallaUnirseConClave'
export { CLAVE_ACTIVIDADES, claveActividad, useActividad, useParticipantes } from './useActividades'
export type { Actividad, FaseActividad } from './tipos'
export type { Participante } from './actividades.api'
export { CamposTamanoEquipos } from './CamposTamanoEquipos'
export { useConfigurarFuncionMutation } from './useActividades'
export { ErrorActividad } from './actividades.api'
export { formatearFecha, formatearFechaHora } from './formato'
export {
  SECCIONES_ESPACIO_EQUIPO,
  bitacoraPropiaHabilitada,
  estaHabilitada,
  primeraSeccionHabilitada,
} from './espacioEquipo'
export { TAREAS_PROCESO_COLABORATIVO } from './configuracionFunciones'
export { FUNCIONES_SIMPLES } from './configuracionFunciones'
export { infoFase } from './fase'
export {
  INFO_CONSULTA,
  ORDEN_CONSULTAS,
  consultaDeActividad,
  type ConsultaActividades,
} from './consultas'
export {
  ETIQUETA_ETAPA,
  ETIQUETA_ETAPA_PARTICIPA,
  ORDEN_ETAPAS,
  etapaConsultable,
  subetapaInicial,
  destinoSubetapa,
  esAjusteDeCreacion,
  etapaActual,
  organizaActividad,
  puedePlanificar,
  resolverSubetapa,
  rutaSubetapa,
  subetapasDe,
  type EtapaActividad,
  type Subetapa,
} from './etapas'
export { guardarUltimaSubetapa, leerUltimaSubetapa } from './ultimaSubetapa'
