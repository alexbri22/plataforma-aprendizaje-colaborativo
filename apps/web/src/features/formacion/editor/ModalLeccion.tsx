import { useId, useRef, useState, type FormEvent } from 'react'
import {
  ETIQUETAS_TIPO_LECCION,
  LARGO_MAXIMO_LECCION,
  type CuestionarioAutoevaluacion,
  type TipoLeccion,
} from '@plataforma/shared'
import {
  AvisoError,
  Button,
  Checkbox,
  Input,
  Modal,
  Select,
  Textarea,
  useLlevarAlPrimerError,
} from '../../../components/ui'
import { ErrorFormacion, type DatosLeccion, type LeccionAdmin } from '../formacion.api'
import { Markdown } from '../Markdown'
import { BarraFormato } from './BarraFormato'
import { cuestionarioNuevo } from './cuestionario'
import { EditorCuestionario } from './EditorCuestionario'
import styles from './ModalLeccion.module.css'

const TIPOS_PROPIOS: Exclude<TipoLeccion, 'recurso'>[] = [
  'lectura',
  'practica',
  'reflexion',
  'autoevaluacion',
]

const ETIQUETA_CONTENIDO: Record<TipoLeccion, string> = {
  recurso: 'Introducción (opcional)',
  lectura: 'Contenido de la lectura',
  practica: 'Instrucciones de la práctica',
  reflexion: 'Pregunta para reflexionar',
  autoevaluacion: 'Instrucciones (opcional)',
}

export interface ModalLeccionProps {
  /** La lección a editar; null para escribir una nueva. */
  leccion: LeccionAdmin | null
  onGuardar: (datos: Partial<DatosLeccion>) => Promise<void>
  onCerrar: () => void
  /** Solo en lecciones de recurso: abre la biblioteca para elegir otro. */
  onCambiarRecurso?: () => void
}

// Los errores que tienen un control en este formulario. El resto (los
// mínimos de un curso publicado: `lecciones`, `lecciones.<id>`) no tiene dónde
// mostrarse junto a un campo y va en el aviso de arriba. Los del cuestionario
// (`cuestionario…`) los muestra el editor de preguntas junto a su lugar.
const CAMPOS_DEL_MODAL = ['tipo', 'titulo', 'contenido', 'duracionMin']

function tieneControl(campo: string): boolean {
  return CAMPOS_DEL_MODAL.includes(campo) || campo.startsWith('cuestionario')
}

// Se monta solo cuando está abierto: cada apertura empieza con el formulario
// limpio o con los datos de la lección.
export function ModalLeccion({
  leccion,
  onGuardar,
  onCerrar,
  onCambiarRecurso,
}: ModalLeccionProps) {
  const esRecurso = leccion?.tipo === 'recurso'
  const idContenido = useId()
  const [tipo, setTipo] = useState<TipoLeccion>(leccion?.tipo ?? 'lectura')
  const [titulo, setTitulo] = useState(leccion?.titulo ?? '')
  const [contenido, setContenido] = useState(leccion?.contenido ?? '')
  const [duracion, setDuracion] = useState(
    leccion?.duracionMin === null || leccion?.duracionMin === undefined
      ? ''
      : String(leccion.duracionMin),
  )
  const [obligatoria, setObligatoria] = useState(leccion?.obligatoria ?? true)
  const [cuestionario, setCuestionario] = useState<CuestionarioAutoevaluacion>(
    () => leccion?.cuestionario ?? cuestionarioNuevo(),
  )
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [vistaPrevia, setVistaPrevia] = useState(false)
  const [guardando, setGuardando] = useState(false)
  // Cada intento fallido cuenta uno: después de pintar los errores, la vista
  // del popup va al primero (un campo en rojo o el aviso de arriba). Sin esto
  // el error puede quedar fuera de la vista y parece que no pasó nada.
  const [fallos, setFallos] = useState(0)
  const formulario = useRef<HTMLFormElement>(null)
  useLlevarAlPrimerError(formulario, fallos)

  async function alEnviar(evento: FormEvent) {
    evento.preventDefault()
    setErrores({})
    setMensaje(null)
    setGuardando(true)
    try {
      await onGuardar({
        tipo,
        titulo,
        contenido,
        obligatoria,
        duracionMin: duracion.trim() === '' ? null : Number(duracion),
        // Solo una autoevaluación lleva preguntas.
        cuestionario: tipo === 'autoevaluacion' ? cuestionario : null,
      })
    } catch (error) {
      if (error instanceof ErrorFormacion && error.detallePorCampo) {
        setErrores(error.detallePorCampo)
        const sinControl = Object.entries(error.detallePorCampo)
          .filter(([campo]) => !tieneControl(campo))
          .map(([, texto]) => texto)
        if (sinControl.length > 0) setMensaje(sinControl.join(' '))
      } else {
        setMensaje(error instanceof Error ? error.message : 'Ocurrió un error inesperado.')
      }
      setGuardando(false)
      setFallos((n) => n + 1)
    }
  }

  return (
    <Modal
      abierto
      amplio
      onCerrar={onCerrar}
      titulo={leccion ? 'Editar lección' : 'Escribir lección'}
      descripcion={
        esRecurso
          ? 'El título y la duración son opcionales: si los dejas vacíos, se usan los del recurso.'
          : 'Contenido propio de este curso. No aparece en la biblioteca de recursos.'
      }
    >
      <form
        ref={formulario}
        className={styles.formulario}
        onSubmit={(e) => void alEnviar(e)}
        noValidate
      >
        {mensaje ? <AvisoError mensaje={mensaje} /> : null}

        {esRecurso ? (
          <div className={styles.recurso}>
            <div>
              <p className={styles.recursoTitulo}>{leccion?.recurso?.titulo}</p>
              {leccion?.recurso?.estatus !== 'publicado' ? (
                <p className={styles.recursoAviso}>
                  Este recurso ya no está publicado: elige otro para reparar la lección.
                </p>
              ) : null}
            </div>
            <Button variant="secondary" size="sm" onClick={onCambiarRecurso}>
              Cambiar recurso
            </Button>
          </div>
        ) : null}

        {esRecurso ? null : (
          <Select
            label="Tipo de lección"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoLeccion)}
            error={errores.tipo}
          >
            {TIPOS_PROPIOS.map((t) => (
              <option key={t} value={t}>
                {ETIQUETAS_TIPO_LECCION[t]}
              </option>
            ))}
          </Select>
        )}

        <Input
          label={esRecurso ? 'Título (opcional)' : 'Título'}
          value={titulo}
          maxLength={LARGO_MAXIMO_LECCION.titulo}
          onChange={(e) => setTitulo(e.target.value)}
          error={errores.titulo}
          placeholder={esRecurso ? leccion?.recurso?.titulo : undefined}
        />

        <BarraFormato
          idCampo={idContenido}
          valor={contenido}
          onCambiar={setContenido}
          maxLength={LARGO_MAXIMO_LECCION.contenido}
        />
        <Textarea
          id={idContenido}
          label={ETIQUETA_CONTENIDO[tipo]}
          value={contenido}
          maxLength={LARGO_MAXIMO_LECCION.contenido}
          onChange={(e) => setContenido(e.target.value)}
          error={errores.contenido}
          rows={esRecurso || tipo === 'reflexion' || tipo === 'autoevaluacion' ? 3 : 10}
        />
        {contenido ? (
          <div>
            <Button
              variant="secondary"
              size="sm"
              aria-expanded={vistaPrevia}
              onClick={() => setVistaPrevia((v) => !v)}
            >
              {vistaPrevia ? 'Ocultar vista previa' : 'Vista previa'}
            </Button>
            {vistaPrevia ? (
              <div className={styles.vistaPrevia}>
                <Markdown fuente={contenido} />
              </div>
            ) : null}
          </div>
        ) : null}

        {tipo === 'autoevaluacion' ? (
          <EditorCuestionario valor={cuestionario} onCambiar={setCuestionario} errores={errores} />
        ) : null}

        <div className={styles.fila}>
          <Input
            label={esRecurso ? 'Duración en minutos (opcional)' : 'Duración en minutos'}
            type="number"
            inputMode="numeric"
            min={1}
            max={240}
            value={duracion}
            onChange={(e) => setDuracion(e.target.value)}
            error={errores.duracionMin}
            placeholder={
              esRecurso && leccion?.recurso?.duracionMin
                ? String(leccion.recurso.duracionMin)
                : undefined
            }
          />
          <div className={styles.obligatoria}>
            <Checkbox
              label="Lección obligatoria"
              checked={obligatoria}
              onChange={(e) => setObligatoria(e.target.checked)}
            />
          </div>
        </div>

        <div className={styles.acciones}>
          <Button variant="secondary" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={guardando}>
            {leccion ? 'Guardar lección' : 'Agregar lección'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
