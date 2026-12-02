import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppShell } from '../../components/AppShell'
import {
  AvisoError,
  Button,
  Card,
  Checkbox,
  IconoCargando,
  Input,
  Textarea,
} from '../../components/ui'
import { useCrearActividadMutation } from './useActividades'
import { validarCampoRequerido } from './validacion'
import styles from './PantallaCrearActividad.module.css'

// Solo la descripción (propuesta del 21 nov): las fechas, los días para
// reconocer y los equipos esperados nacen con valores por defecto y se
// ajustan en Planeación, que es lo que se abre al crear.
interface Valores {
  nombre: string
  objetivo: string
  informacionGeneral: string
}

type Errores = Partial<Record<keyof Valores, string>>

const VALORES_INICIALES: Valores = {
  nombre: '',
  objetivo: '',
  informacionGeneral: '',
}

// Pendiente de confirmar en reunión de equipo (ver comentario en
// DatosCrearActividad, actividades.api.ts): son telemetría, no modos de
// gestión — la actividad no cambia de comportamiento según lo que se marque
// aquí, cada función de seguimiento se configura por separado.
const TIPOS_ACTIVIDAD_PERCIBIDA = ['Dirigida', 'Semi-dirigida', 'Autodirigida']

const MENSAJE_ERROR_GENERICO = 'No pudimos crear la actividad. Intenta de nuevo.'

function obtenerError(campo: keyof Valores, valores: Valores): string | undefined {
  return validarCampoRequerido(valores[campo])
}

export function PantallaCrearActividad() {
  const navigate = useNavigate()
  const mutacion = useCrearActividadMutation()
  const [valores, setValores] = useState<Valores>(VALORES_INICIALES)
  const [tipoPercibido, setTipoPercibido] = useState<string | null>(null)
  const [errores, setErrores] = useState<Errores>({})
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  function actualizarCampo(campo: keyof Valores, valor: string) {
    setValores((actuales) => ({ ...actuales, [campo]: valor }))
  }

  function manejarCambio(campo: keyof Valores) {
    return (evento: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      actualizarCampo(campo, evento.target.value)
  }

  function validarCampo(campo: keyof Valores) {
    setErrores((actuales) => ({ ...actuales, [campo]: obtenerError(campo, valores) }))
  }

  // A lo más uno: elegir otro reemplaza la selección; elegir el mismo la
  // quita, para no forzar una respuesta en un campo opcional.
  function seleccionarTipoPercibido(tipo: string) {
    setTipoPercibido((actual) => (actual === tipo ? null : tipo))
  }

  async function manejarEnvio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()

    const campos = Object.keys(VALORES_INICIALES) as (keyof Valores)[]
    const nuevosErrores: Errores = {}
    for (const campo of campos) {
      nuevosErrores[campo] = obtenerError(campo, valores)
    }
    setErrores(nuevosErrores)

    const campoInvalido = campos.find((campo) => nuevosErrores[campo])
    if (campoInvalido) {
      document.getElementById(campoInvalido)?.focus()
      return
    }

    setErrorEnvio(null)
    try {
      const nueva = await mutacion.mutateAsync({
        nombre: valores.nombre,
        objetivo: valores.objetivo,
        informacionGeneral: valores.informacionGeneral,
        tipoActividadPercibida: tipoPercibido ?? undefined,
      })
      navigate(`/actividades/${nueva.id}/creacion/planeacion`)
    } catch {
      setErrorEnvio(MENSAJE_ERROR_GENERICO)
    }
  }

  return (
    <AppShell
      seccionActiva="actividades-creacion"
      titulo="Crear actividad"
      volverA={'/actividades/en-creacion'}
    >
      <Card className={styles.card}>
        <form className={styles.formulario} onSubmit={manejarEnvio} noValidate>
          {errorEnvio ? <AvisoError mensaje={errorEnvio} /> : null}

          <section className={styles.seccion} aria-labelledby="seccion-participantes">
            <h2 id="seccion-participantes" className={styles.seccionTitulo}>
              Lo que verán los participantes
            </h2>
            <Input
              id="nombre"
              label="Nombre de la actividad"
              ayuda="Así aparece en la lista de los participantes."
              value={valores.nombre}
              onChange={manejarCambio('nombre')}
              onBlur={() => validarCampo('nombre')}
              error={errores.nombre}
              disabled={mutacion.isPending}
              required
            />
            <Textarea
              id="objetivo"
              label="Objetivo"
              ayuda="Qué se espera que logren. Aparece en la tarjeta de la actividad."
              rows={2}
              value={valores.objetivo}
              onChange={manejarCambio('objetivo')}
              onBlur={() => validarCampo('objetivo')}
              error={errores.objetivo}
              disabled={mutacion.isPending}
              required
            />
            <Textarea
              id="informacionGeneral"
              label="Información general"
              ayuda="Qué producto deben entregar los equipos y qué mínimos debe cumplir."
              rows={2}
              value={valores.informacionGeneral}
              onChange={manejarCambio('informacionGeneral')}
              onBlur={() => validarCampo('informacionGeneral')}
              error={errores.informacionGeneral}
              disabled={mutacion.isPending}
              required
            />
          </section>

          {/* El divisor lo pone el bloque y no el fieldset: el navegador corta
              el borde de un fieldset a la altura de su leyenda. */}
          <div className={styles.seccion}>
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>
                ¿Cómo describirías esta actividad? <span className={styles.opcional}>Opcional</span>
              </legend>
              <p className={styles.ayuda}>Solo para estadística; no cambia nada de la actividad.</p>
              <div className={styles.opciones}>
                {TIPOS_ACTIVIDAD_PERCIBIDA.map((tipo) => (
                  <Checkbox
                    key={tipo}
                    label={tipo}
                    checked={tipoPercibido === tipo}
                    onChange={() => seleccionarTipoPercibido(tipo)}
                    disabled={mutacion.isPending}
                  />
                ))}
              </div>
            </fieldset>
          </div>

          <p className={styles.nota}>Las fechas se proponen solas y las ajustas en Planeación.</p>
          <Button type="submit" disabled={mutacion.isPending} className={styles.enviar}>
            {mutacion.isPending ? (
              <>
                <IconoCargando />
                Creando…
              </>
            ) : (
              'Crear actividad'
            )}
          </Button>
        </form>
      </Card>
    </AppShell>
  )
}
