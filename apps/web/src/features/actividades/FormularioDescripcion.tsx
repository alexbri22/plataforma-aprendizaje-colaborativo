import { useState, type FormEvent } from 'react'
import { AvisoError, Button, Card, IconoCargando, Input, Textarea } from '../../components/ui'
import { ErrorActividad } from './actividades.api'
import { IndicadorCampo, type EstadoCampo } from './IndicadorCampo'
import type { Actividad } from './tipos'
import { useEditarActividadMutation } from './useActividades'
import { validarCampoRequerido } from './validacion'
import styles from './FormularioDescripcion.module.css'

type Campo = 'nombre' | 'objetivo' | 'informacionGeneral'
const CAMPOS: Campo[] = ['nombre', 'objetivo', 'informacionGeneral']

const valoresDe = (actividad: Actividad): Record<Campo, string> => ({
  nombre: actividad.nombre,
  objetivo: actividad.objetivo,
  informacionGeneral: actividad.informacionGeneral ?? '',
})

// La pestaña Descripción durante la creación (propuesta del 21 nov): lo que
// se capturó al crear la actividad, editable hasta que empiece el desarrollo.
// Se guarda con un botón y no campo por campo: son textos largos que se
// corrigen juntos.
export function FormularioDescripcion({ actividad }: { actividad: Actividad }) {
  const editar = useEditarActividadMutation(actividad.id)
  const guardados = valoresDe(actividad)
  const [valores, setValores] = useState(guardados)
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({})
  const [estado, setEstado] = useState<EstadoCampo | undefined>()
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  const cambios = Object.fromEntries(
    CAMPOS.filter((campo) => valores[campo].trim() !== guardados[campo]).map((campo) => [
      campo,
      valores[campo].trim(),
    ]),
  )
  const hayCambios = Object.keys(cambios).length > 0

  async function manejarEnvio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const nuevosErrores = Object.fromEntries(
      CAMPOS.map((campo) => [campo, validarCampoRequerido(valores[campo])]),
    ) as Partial<Record<Campo, string>>
    setErrores(nuevosErrores)
    const invalido = CAMPOS.find((campo) => nuevosErrores[campo])
    if (invalido) {
      document.getElementById(`descripcion-${invalido}`)?.focus()
      return
    }

    setErrorEnvio(null)
    setEstado({ status: 'guardando' })
    try {
      await editar.mutateAsync(cambios)
      setEstado({ status: 'guardado' })
    } catch (error) {
      setEstado(undefined)
      if (error instanceof ErrorActividad && error.detallePorCampo) {
        setErrores(error.detallePorCampo)
      } else {
        setErrorEnvio(
          error instanceof ErrorActividad ? error.message : 'No pudimos guardar los cambios.',
        )
      }
    }
  }

  const cambiar = (campo: Campo) => (evento: { target: { value: string } }) =>
    setValores((previo) => ({ ...previo, [campo]: evento.target.value }))

  return (
    <Card className={styles.card}>
      <form className={styles.formulario} onSubmit={manejarEnvio} noValidate>
        {errorEnvio ? <AvisoError mensaje={errorEnvio} /> : null}
        <h2 className={styles.titulo}>Lo que verán los participantes</h2>
        <Input
          id="descripcion-nombre"
          label="Nombre de la actividad"
          ayuda="Así aparece en la lista de los participantes."
          value={valores.nombre}
          onChange={cambiar('nombre')}
          error={errores.nombre}
          disabled={editar.isPending}
        />
        <Textarea
          id="descripcion-objetivo"
          label="Objetivo"
          ayuda="Qué se espera que logren. Aparece en la tarjeta de la actividad."
          rows={2}
          value={valores.objetivo}
          onChange={cambiar('objetivo')}
          error={errores.objetivo}
          disabled={editar.isPending}
        />
        <Textarea
          id="descripcion-informacionGeneral"
          label="Información general"
          ayuda="Qué producto deben entregar los equipos y qué mínimos debe cumplir."
          rows={3}
          value={valores.informacionGeneral}
          onChange={cambiar('informacionGeneral')}
          error={errores.informacionGeneral}
          disabled={editar.isPending}
        />
        <div className={styles.acciones}>
          <Button type="submit" disabled={!hayCambios || editar.isPending}>
            {editar.isPending ? (
              <>
                <IconoCargando />
                Guardando…
              </>
            ) : (
              'Guardar cambios'
            )}
          </Button>
          <IndicadorCampo estado={estado} />
        </div>
        <p className={styles.nota}>Puedes corregirla hasta que empiece el desarrollo.</p>
      </form>
    </Card>
  )
}
