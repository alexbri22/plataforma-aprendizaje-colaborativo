import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ETIQUETAS_AREA, ETIQUETAS_NIVEL_CURSO } from '@plataforma/shared'
import {
  AvisoError,
  Button,
  IconoCargando,
  Input,
  Modal,
  Paginacion,
  Select,
  useLlevarAlPrimerError,
} from '../../components/ui'
import { ErrorFormacion } from './formacion.api'
import { useAsignarCurso } from './useFormacionActividad'
import { useCursosPublicos } from './useCursos'
import { useValorDiferido } from './useValorDiferido'
import styles from './FormacionActividad.module.css'

const POR_PAGINA = 6

/*
 * Asignar un curso publicado a la actividad (INT-01, incremento 7): a todo
 * el grupo o a un participante, como requerido o sugerido. Los cursos que ya
 * son del grupo aparecen sin poder elegirse.
 */
export interface ModalAsignarCursoProps {
  idActividad: string
  participantes: { idMembresia: string; nombre: string }[]
  /** Cursos ya asignados a todo el grupo. */
  idsDelGrupo: ReadonlySet<string>
  onCerrar: () => void
}

export function ModalAsignarCurso({
  idActividad,
  participantes,
  idsDelGrupo,
  onCerrar,
}: ModalAsignarCursoProps) {
  const [busqueda, setBusqueda] = useState('')
  const texto = useValorDiferido(busqueda.trim())
  const [idCurso, setIdCurso] = useState<string | null>(null)
  const [para, setPara] = useState('grupo')
  const [requerido, setRequerido] = useState('requerido')
  // La página se recuerda junto con la búsqueda: si cambia, vuelve a la 1.
  const [paginaElegida, setPaginaElegida] = useState({ texto, pagina: 1 })
  const pagina = paginaElegida.texto === texto ? paginaElegida.pagina : 1
  const cursos = useCursosPublicos({ texto: texto || undefined, pagina, porPagina: POR_PAGINA })
  const asignar = useAsignarCurso(idActividad)
  const errores =
    asignar.error instanceof ErrorFormacion ? (asignar.error.detallePorCampo ?? {}) : {}
  // Si el servidor rechaza la asignación, la vista del popup va al error.
  const formulario = useRef<HTMLFormElement>(null)
  useLlevarAlPrimerError(formulario, asignar.error)

  function alEnviar(evento: FormEvent) {
    evento.preventDefault()
    if (!idCurso) return
    asignar.mutate(
      {
        idCurso,
        requerido: requerido === 'requerido',
        idMembresia: para === 'grupo' ? null : para,
      },
      { onSuccess: onCerrar },
    )
  }

  return (
    <Modal
      abierto
      amplio
      onCerrar={onCerrar}
      titulo="Asignar un curso"
      descripcion="Elige un curso publicado del Centro de formación y para quién es."
    >
      <form ref={formulario} className={styles.formulario} onSubmit={alEnviar} noValidate>
        {asignar.isError && Object.keys(errores).length === 0 ? (
          <AvisoError mensaje={asignar.error.message} />
        ) : null}

        <Input
          label="Buscar un curso"
          type="search"
          placeholder="Ej. acuerdos o retrospectiva"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />

        <fieldset className={styles.cursos}>
          <legend className={styles.leyenda}>Curso</legend>
          {cursos.isPending ? (
            <div role="status" aria-label="Cargando cursos">
              <IconoCargando size={20} />
            </div>
          ) : cursos.isError ? (
            <AvisoError mensaje={cursos.error.message} />
          ) : cursos.data.cursos.length === 0 ? (
            <p className={styles.nota}>No encontramos cursos con esa búsqueda.</p>
          ) : (
            cursos.data.cursos.map((c) => {
              const delGrupo = idsDelGrupo.has(c.idCurso)
              return (
                <label
                  key={c.idCurso}
                  className={[styles.opcionCurso, delGrupo ? styles.opcionDeshabilitada : null]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <input
                    type="radio"
                    name="curso"
                    checked={idCurso === c.idCurso}
                    disabled={delGrupo}
                    onChange={() => setIdCurso(c.idCurso)}
                  />
                  <span className={styles.opcionTexto}>
                    <span className={styles.opcionTitulo}>{c.titulo}</span>
                    <span className={styles.nota}>
                      {delGrupo
                        ? 'Ya está asignado a todo el grupo'
                        : [
                            c.area ? ETIQUETAS_AREA[c.area] : null,
                            c.nivel ? ETIQUETAS_NIVEL_CURSO[c.nivel] : null,
                            `${c.numLecciones} ${c.numLecciones === 1 ? 'lección' : 'lecciones'}`,
                            `${c.duracionMin} min`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                    </span>
                    {/* Para revisarlo antes de asignarlo, sin perder lo elegido
                        aquí: se abre en otra pestaña. */}
                    <Link
                      to={`/cursos/${c.idCurso}`}
                      target="_blank"
                      rel="noopener"
                      className={styles.verCurso}
                      aria-label={`Ver «${c.titulo}» en otra pestaña`}
                    >
                      Ver curso ↗
                    </Link>
                  </span>
                </label>
              )
            })
          )}
          {cursos.data ? (
            // Paginacion (DESIGN.md) cuenta páginas desde 0; la API desde 1.
            <Paginacion
              etiqueta="Páginas de cursos"
              total={cursos.data.paginacion.total}
              tamano={cursos.data.paginacion.porPagina}
              pagina={cursos.data.paginacion.pagina - 1}
              onCambiar={(p) => setPaginaElegida({ texto, pagina: p + 1 })}
            />
          ) : null}
          {errores.idCurso ? (
            <p className={styles.error} role="alert">
              {errores.idCurso}
            </p>
          ) : null}
        </fieldset>

        <div className={styles.fila}>
          <Select
            label="Para"
            value={para}
            onChange={(e) => setPara(e.target.value)}
            error={errores.idMembresia}
          >
            <option value="grupo">Todo el grupo</option>
            {participantes.map((p) => (
              <option key={p.idMembresia} value={p.idMembresia}>
                Solo {p.nombre}
              </option>
            ))}
          </Select>
          <Select label="Cómo" value={requerido} onChange={(e) => setRequerido(e.target.value)}>
            <option value="requerido">Requerido: se espera que lo termine</option>
            <option value="sugerido">Sugerido: es opcional</option>
          </Select>
        </div>

        <div className={styles.acciones}>
          <Button variant="secondary" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!idCurso || asignar.isPending}>
            Asignar curso
          </Button>
        </div>
      </form>
    </Modal>
  )
}
