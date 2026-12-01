import { useId } from 'react'
import {
  LIMITES_AUTOEVALUACION,
  type CuestionarioAutoevaluacion,
  type OpcionAutoevaluacion,
  type PreguntaAutoevaluacion,
} from '@plataforma/shared'
import { opcionVacia, preguntaVacia } from './cuestionario'
import { Button, Input, Textarea } from '../../../components/ui'
import styles from './EditorCuestionario.module.css'

/*
 * Las preguntas de una lección de autoevaluación (incremento 7). Cada
 * pregunta lleva de 2 a 5 opciones, exactamente una correcta, y cada opción
 * su retroalimentación: lo que lee quien la elige, para que equivocarse
 * enseñe algo. Los errores llegan del servidor con la clave de su lugar
 * (`cuestionario.preguntas.0.opciones.1`) y se muestran junto a él.
 */

const L = LIMITES_AUTOEVALUACION

export interface EditorCuestionarioProps {
  valor: CuestionarioAutoevaluacion
  onCambiar: (valor: CuestionarioAutoevaluacion) => void
  errores: Record<string, string>
}

export function EditorCuestionario({ valor, onCambiar, errores }: EditorCuestionarioProps) {
  const { preguntas } = valor

  function cambiarPregunta(i: number, cambio: Partial<PreguntaAutoevaluacion>) {
    onCambiar({
      ...valor,
      preguntas: preguntas.map((p, j) => (j === i ? { ...p, ...cambio } : p)),
    })
  }

  return (
    <div className={styles.cuestionario}>
      <div className={styles.minimo}>
        <Input
          label="Mínimo para aprobar (%)"
          ayuda="Porcentaje de respuestas correctas que hace falta. Se puede intentar las veces que se quiera."
          type="number"
          inputMode="numeric"
          min={L.minimoAprobatorio.min}
          max={L.minimoAprobatorio.max}
          value={String(valor.minimoAprobatorio)}
          onChange={(e) => onCambiar({ ...valor, minimoAprobatorio: Number(e.target.value) })}
          error={errores['cuestionario.minimoAprobatorio']}
        />
      </div>

      {errores['cuestionario.preguntas'] || errores.cuestionario ? (
        <p className={styles.error} role="alert">
          {errores['cuestionario.preguntas'] ?? errores.cuestionario}
        </p>
      ) : null}

      <ol className={styles.preguntas}>
        {preguntas.map((pregunta, i) => (
          <li key={i}>
            <EditorPregunta
              numero={i + 1}
              pregunta={pregunta}
              errores={errores}
              clave={`cuestionario.preguntas.${i}`}
              onCambiar={(cambio) => cambiarPregunta(i, cambio)}
              onQuitar={
                preguntas.length > L.preguntas.min
                  ? () => onCambiar({ ...valor, preguntas: preguntas.filter((_, j) => j !== i) })
                  : undefined
              }
            />
          </li>
        ))}
      </ol>

      {preguntas.length < L.preguntas.max ? (
        <div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onCambiar({ ...valor, preguntas: [...preguntas, preguntaVacia()] })}
          >
            Agregar pregunta
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function EditorPregunta({
  numero,
  pregunta,
  errores,
  clave,
  onCambiar,
  onQuitar,
}: {
  numero: number
  pregunta: PreguntaAutoevaluacion
  errores: Record<string, string>
  clave: string
  onCambiar: (cambio: Partial<PreguntaAutoevaluacion>) => void
  onQuitar?: () => void
}) {
  const grupo = useId()
  const { opciones } = pregunta

  function cambiarOpcion(j: number, cambio: Partial<OpcionAutoevaluacion>) {
    onCambiar({ opciones: opciones.map((o, k) => (k === j ? { ...o, ...cambio } : o)) })
  }

  function marcarCorrecta(j: number) {
    onCambiar({ opciones: opciones.map((o, k) => ({ ...o, correcta: k === j })) })
  }

  function quitarOpcion(j: number) {
    const restantes = opciones.filter((_, k) => k !== j)
    // Si se quita la correcta, la primera que queda pasa a serlo.
    if (!restantes.some((o) => o.correcta)) restantes[0] = { ...restantes[0], correcta: true }
    onCambiar({ opciones: restantes })
  }

  return (
    <fieldset className={styles.pregunta}>
      <legend className={styles.preguntaTitulo}>Pregunta {numero}</legend>
      <Textarea
        label="Pregunta"
        value={pregunta.enunciado}
        maxLength={L.enunciado}
        rows={2}
        onChange={(e) => onCambiar({ enunciado: e.target.value })}
        error={errores[clave]}
      />

      <div
        className={styles.opciones}
        role="group"
        aria-label={`Opciones de la pregunta ${numero}`}
      >
        {opciones.map((opcion, j) => (
          <div key={j} className={styles.opcion}>
            <label className={styles.correcta}>
              <input
                type="radio"
                name={grupo}
                checked={opcion.correcta}
                onChange={() => marcarCorrecta(j)}
              />
              <span>Correcta</span>
              <span className={styles.srOnly}>: opción {j + 1}</span>
            </label>
            <div className={styles.opcionCampos}>
              <Input
                label={`Opción ${j + 1}`}
                value={opcion.texto}
                maxLength={L.opcion}
                onChange={(e) => cambiarOpcion(j, { texto: e.target.value })}
                error={errores[`${clave}.opciones.${j}`]}
              />
              <Textarea
                label={`Retroalimentación de la opción ${j + 1}`}
                ayuda={
                  opcion.correcta
                    ? 'Qué confirma esta respuesta.'
                    : 'Por qué no es la adecuada; se muestra a quien la elige.'
                }
                value={opcion.retroalimentacion}
                maxLength={L.retroalimentacion}
                rows={2}
                onChange={(e) => cambiarOpcion(j, { retroalimentacion: e.target.value })}
                error={errores[`${clave}.opciones.${j}.retroalimentacion`]}
              />
            </div>
            {opciones.length > L.opciones.min ? (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Quitar la opción ${j + 1} de la pregunta ${numero}`}
                onClick={() => quitarOpcion(j)}
              >
                Quitar
              </Button>
            ) : null}
          </div>
        ))}
      </div>

      {errores[`${clave}.opciones`] || errores[`${clave}.correcta`] ? (
        <p className={styles.error} role="alert">
          {errores[`${clave}.opciones`] ?? errores[`${clave}.correcta`]}
        </p>
      ) : null}

      <div className={styles.accionesPregunta}>
        {opciones.length < L.opciones.max ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onCambiar({ opciones: [...opciones, opcionVacia()] })}
          >
            Agregar opción
          </Button>
        ) : (
          <span />
        )}
        {onQuitar ? (
          <Button variant="ghost" size="sm" onClick={onQuitar}>
            Quitar pregunta {numero}
          </Button>
        ) : null}
      </div>
    </fieldset>
  )
}
