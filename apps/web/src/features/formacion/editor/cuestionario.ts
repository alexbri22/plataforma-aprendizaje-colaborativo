import {
  LIMITES_AUTOEVALUACION,
  type CuestionarioAutoevaluacion,
  type OpcionAutoevaluacion,
  type PreguntaAutoevaluacion,
} from '@plataforma/shared'

/* Valores de partida del editor de autoevaluación (EditorCuestionario.tsx). */

const L = LIMITES_AUTOEVALUACION

export function opcionVacia(correcta = false): OpcionAutoevaluacion {
  return { texto: '', correcta, retroalimentacion: '' }
}

export function preguntaVacia(): PreguntaAutoevaluacion {
  return { enunciado: '', opciones: [opcionVacia(true), opcionVacia()] }
}

export function cuestionarioNuevo(): CuestionarioAutoevaluacion {
  return { minimoAprobatorio: L.minimoAprobatorio.porDefecto, preguntas: [preguntaVacia()] }
}
