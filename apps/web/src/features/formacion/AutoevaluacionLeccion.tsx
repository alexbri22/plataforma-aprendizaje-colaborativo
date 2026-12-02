import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { CuestionarioParaResponder } from '@plataforma/shared'
import { AvisoError, Button } from '../../components/ui'
import type { ConstanciaResumen, MiAutoevaluacion, ResultadoAutoevaluacion } from './formacion.api'
import { useResponderAutoevaluacion } from './useProgreso'
import styles from './AutoevaluacionLeccion.module.css'

/*
 * Responder una autoevaluación (incremento 7). La calificación es del
 * servidor: aquí llegan las preguntas sin la respuesta correcta. Después de
 * enviar, cada pregunta dice si acertó y la retroalimentación de lo que se
 * eligió; la opción correcta solo se señala al aprobar, para que reintentar
 * no sea adivinar por descarte. Intentos ilimitados y resultados privados.
 * Aprobar completa la lección (no hay "Marcar como completada"); si era lo
 * último, termina el curso. Confirmed Green al aprobar, como el resto del
 * progreso de Formación.
 */
export interface AutoevaluacionLeccionProps {
  idCurso: string
  idLeccion: string
  cuestionario: CuestionarioParaResponder
  /** Con sesión: lo que ya llevo. undefined sin sesión. */
  previo: MiAutoevaluacion | undefined
  conSesion: boolean
  alTerminarCurso: (constancias: ConstanciaResumen[]) => void
}

export function AutoevaluacionLeccion({
  idCurso,
  idLeccion,
  cuestionario,
  previo,
  conSesion,
  alTerminarCurso,
}: AutoevaluacionLeccionProps) {
  const { preguntas, minimoAprobatorio } = cuestionario
  const [respuestas, setRespuestas] = useState<(number | null)[]>(() => preguntas.map(() => null))
  const [resultado, setResultado] = useState<ResultadoAutoevaluacion | null>(null)
  const responder = useResponderAutoevaluacion(idCurso)
  const completas = respuestas.every((r) => r !== null)
  const bloqueadas = !conSesion || resultado !== null || responder.isPending

  function alEnviar(evento: FormEvent) {
    evento.preventDefault()
    if (!completas) return
    responder.mutate(
      { idLeccion, respuestas: respuestas as number[] },
      {
        onSuccess: (r) => {
          setResultado(r)
          if (r.cursoCompletadoAhora) alTerminarCurso(r.constanciasNuevas)
        },
      },
    )
  }

  function intentarDeNuevo() {
    setResultado(null)
    setRespuestas(preguntas.map(() => null))
  }

  return (
    <section className={styles.autoevaluacion} aria-labelledby={`titulo-${idLeccion}`}>
      <div className={styles.cabecera}>
        <h3 id={`titulo-${idLeccion}`} className={styles.titulo}>
          Autoevaluación
        </h3>
        <p className={styles.nota}>
          Necesitas al menos {minimoAprobatorio} % de respuestas correctas. Puedes intentarlo las
          veces que quieras; tus resultados solo los ves tú.
        </p>
        {previo?.aprobada ? (
          <p className={styles.aprobadaAntes}>
            <span aria-hidden="true">✓ </span>Ya aprobaste esta autoevaluación (mejor resultado:{' '}
            {previo.mejorPorcentaje} %).
          </p>
        ) : previo && previo.intentos > 0 ? (
          <p className={styles.nota}>
            Llevas {previo.intentos} {previo.intentos === 1 ? 'intento' : 'intentos'}; tu mejor
            resultado es {previo.mejorPorcentaje} %.
          </p>
        ) : null}
      </div>

      <form onSubmit={alEnviar} className={styles.formulario} noValidate>
        <ol className={styles.preguntas}>
          {preguntas.map((pregunta, i) => {
            const revision = resultado?.preguntas[i]
            return (
              <li key={i}>
                <fieldset className={styles.pregunta} disabled={bloqueadas}>
                  <legend className={styles.enunciado}>
                    {i + 1}. {pregunta.enunciado}
                  </legend>
                  <div className={styles.opciones}>
                    {pregunta.opciones.map((opcion, j) => {
                      const esLaCorrecta = revision?.indiceCorrecto === j
                      return (
                        <label
                          key={j}
                          className={[styles.opcion, esLaCorrecta ? styles.opcionCorrecta : null]
                            .filter(Boolean)
                            .join(' ')}
                        >
                          <input
                            type="radio"
                            name={`pregunta-${idLeccion}-${i}`}
                            checked={respuestas[i] === j}
                            onChange={() =>
                              setRespuestas((actual) => actual.map((r, k) => (k === i ? j : r)))
                            }
                          />
                          <span>{opcion.texto}</span>
                          {esLaCorrecta ? (
                            <span className={styles.marcaCorrecta}>Respuesta correcta</span>
                          ) : null}
                        </label>
                      )
                    })}
                  </div>
                  {revision ? (
                    <div className={revision.correcta ? styles.acierto : styles.fallo} role="note">
                      <p className={styles.veredicto}>
                        {revision.correcta ? 'Correcto' : 'No es la respuesta adecuada'}
                      </p>
                      {revision.retroalimentacion ? <p>{revision.retroalimentacion}</p> : null}
                    </div>
                  ) : null}
                </fieldset>
              </li>
            )
          })}
        </ol>

        {responder.isError ? <AvisoError mensaje={responder.error.message} /> : null}

        {resultado ? (
          <div
            className={resultado.aprobada ? styles.resultadoAprobado : styles.resultado}
            role="status"
          >
            <p className={styles.veredicto}>
              {resultado.aprobada
                ? `Aprobaste: ${resultado.aciertos} de ${resultado.total} correctas (${resultado.porcentaje} %).`
                : `Obtuviste ${resultado.porcentaje} % (${resultado.aciertos} de ${resultado.total}); necesitas ${resultado.minimoAprobatorio} %.`}
            </p>
            <p>
              {resultado.aprobada
                ? 'La lección quedó completada.'
                : 'Revisa la retroalimentación de cada pregunta e inténtalo de nuevo.'}
            </p>
            <div>
              <Button variant="secondary" size="sm" onClick={intentarDeNuevo}>
                Intentar de nuevo
              </Button>
            </div>
          </div>
        ) : conSesion ? (
          <div>
            <Button type="submit" disabled={!completas || responder.isPending}>
              Revisar mis respuestas
            </Button>
          </div>
        ) : (
          <p className={styles.nota}>
            <Link to="/ingresar">Ingresa</Link> o <Link to="/registrarse">crea una cuenta</Link>{' '}
            para responder y que cuente para tu curso.
          </p>
        )}
      </form>
    </section>
  )
}
