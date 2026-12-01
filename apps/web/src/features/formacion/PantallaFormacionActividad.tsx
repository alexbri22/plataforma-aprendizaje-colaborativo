import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AppShell } from '../../components/AppShell'
import {
  AvisoError,
  Badge,
  Button,
  Card,
  IconoCargando,
  Modal,
  Paginacion,
} from '../../components/ui'
import type { CursoAsignado, EstadoEnCurso, FormacionDeActividad } from './formacion.api'
import { formatoFecha } from './formato'
import { IconoFlecha } from './iconos'
import { ModalAsignarCurso } from './ModalAsignarCurso'
import { usePaginaLocal } from './usePaginaLocal'
import {
  useCambiarRequerido,
  useFormacionDeActividad,
  useMarcarFormacionVista,
  useQuitarAsignacion,
} from './useFormacionActividad'
import styles from './FormacionActividad.module.css'

/*
 * Formación de una actividad (INT-01, incremento 7;
 * docs/diseno-desarrollo-formacion.md, nota del incremento 7). Quien
 * organiza asigna cursos publicados a todo el grupo o a una persona, como
 * requeridos o sugeridos, y ve quién los terminó; quien participa ve los
 * suyos con su estado. No bloquea nada de la actividad. Confirmed Green para
 * "Terminado", como el resto del progreso de Formación.
 */
export function PantallaFormacionActividad() {
  const { id = '' } = useParams<{ id: string }>()
  const consulta = useFormacionDeActividad(id)
  const contexto = { idActividad: id, seccion: 'formacion' } as const

  return (
    <AppShell seccionActiva="actividades" titulo="Formación" contexto={contexto}>
      <div className={styles.contenido}>
        {consulta.isPending ? (
          <div className={styles.estado} role="status" aria-label="Cargando la formación">
            <IconoCargando size={24} />
          </div>
        ) : consulta.isError ? (
          <AvisoError mensaje={consulta.error.message} />
        ) : consulta.data.vista === 'organiza' ? (
          <VistaOrganiza idActividad={id} formacion={consulta.data} />
        ) : (
          <VistaParticipa idActividad={id} formacion={consulta.data} />
        )}
      </div>
    </AppShell>
  )
}

function minutos(c: CursoAsignado['curso']): string {
  return `${c.numLecciones} ${c.numLecciones === 1 ? 'lección' : 'lecciones'} · ${c.duracionMin} min`
}

function EtiquetaRequerido({ requerido }: { requerido: boolean }) {
  return requerido ? (
    <Badge variant="primary">Requerido</Badge>
  ) : (
    <Badge variant="neutral">Sugerido</Badge>
  )
}

// Los enlaces al curso llevan la actividad de origen: desde el curso y sus
// lecciones se puede volver aquí (origenActividad.tsx).
function TituloCurso({
  curso,
  idActividad,
}: {
  curso: CursoAsignado['curso']
  idActividad: string
}) {
  return (
    <h3 className={styles.titulo}>
      {curso.disponible ? (
        <Link to={`/cursos/${curso.idCurso}?actividad=${idActividad}`}>{curso.titulo}</Link>
      ) : (
        curso.titulo
      )}
    </h3>
  )
}

// ---- Quien organiza ----

const POR_PAGINA_INDIVIDUALES = 10
const POR_PAGINA_AVANCE = 10

function VistaOrganiza({
  idActividad,
  formacion,
}: {
  idActividad: string
  formacion: FormacionDeActividad
}) {
  const [asignando, setAsignando] = useState(false)
  const delGrupo = formacion.asignaciones.filter((a) => a.destinatario === null)
  const individuales = formacion.asignaciones.filter((a) => a.destinatario !== null)
  // Hasta cinco por persona: en un grupo grande son muchas, van por páginas.
  const paginaIndividuales = usePaginaLocal(individuales, POR_PAGINA_INDIVIDUALES)
  const participantes = formacion.participantes ?? []

  return (
    <>
      <div className={styles.introduccion}>
        <p>
          Asigna cursos del Centro de formación a todo el grupo o a una persona.{' '}
          <strong>Requerido</strong>: se espera que lo termine. <strong>Sugerido</strong>: es
          opcional. Ninguno bloquea las etapas de la actividad.
        </p>
        <p className={styles.nota}>
          Aquí ves quién terminó cada curso y cuándo; nada de lo que cada persona hace dentro del
          curso.
        </p>
        {formacion.puedeConfigurar ? (
          <div>
            <Button onClick={() => setAsignando(true)}>Asignar un curso</Button>
          </div>
        ) : null}
      </div>

      <section className={styles.seccion} aria-labelledby="titulo-grupo">
        <h2 id="titulo-grupo" className={styles.tituloSeccion}>
          Para todo el grupo
        </h2>
        {delGrupo.length === 0 ? (
          <p className={styles.nota}>Todavía no hay cursos para todo el grupo.</p>
        ) : (
          <ul className={styles.lista}>
            {delGrupo.map((a) => (
              <li key={a.idAsignacion}>
                <TarjetaOrganiza
                  idActividad={idActividad}
                  asignacion={a}
                  puedeConfigurar={formacion.puedeConfigurar}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.seccion} aria-labelledby="titulo-individuales">
        <h2 id="titulo-individuales" className={styles.tituloSeccion}>
          Para una persona
        </h2>
        <p className={styles.nota}>Solo la persona a quien se asigna lo ve en su actividad.</p>
        {individuales.length === 0 ? (
          <p className={styles.nota}>Todavía no hay cursos asignados a una sola persona.</p>
        ) : (
          <>
            <ul className={styles.lista}>
              {paginaIndividuales.visibles.map((a) => (
                <li key={a.idAsignacion}>
                  <TarjetaOrganiza
                    idActividad={idActividad}
                    asignacion={a}
                    puedeConfigurar={formacion.puedeConfigurar}
                  />
                </li>
              ))}
            </ul>
            <Paginacion
              etiqueta="Páginas de cursos para una persona"
              total={paginaIndividuales.total}
              tamano={paginaIndividuales.tamano}
              pagina={paginaIndividuales.pagina}
              onCambiar={paginaIndividuales.setPagina}
            />
          </>
        )}
      </section>

      {asignando ? (
        <ModalAsignarCurso
          idActividad={idActividad}
          participantes={participantes}
          idsDelGrupo={new Set(delGrupo.map((a) => a.curso.idCurso))}
          onCerrar={() => setAsignando(false)}
        />
      ) : null}
    </>
  )
}

function TarjetaOrganiza({
  idActividad,
  asignacion: a,
  puedeConfigurar,
}: {
  idActividad: string
  asignacion: CursoAsignado
  puedeConfigurar: boolean
}) {
  const cambiar = useCambiarRequerido(idActividad)
  const quitar = useQuitarAsignacion(idActividad)
  const avance = a.avance ?? []
  const terminaron = avance.filter((p) => p.fechaFinalizacion !== null).length
  // En un grupo grande la lista de quién lo terminó va por páginas.
  const paginaAvance = usePaginaLocal(avance, POR_PAGINA_AVANCE)
  const ocupado = cambiar.isPending || quitar.isPending
  // Quitar pide confirmación: se borra al instante y, para volver, habría que
  // asignarlo de nuevo.
  const [confirmandoQuitar, setConfirmandoQuitar] = useState(false)

  return (
    <Card className={styles.tarjeta}>
      <div className={styles.meta}>
        <span className={styles.insignias}>
          <EtiquetaRequerido requerido={a.requerido} />
          {a.curso.disponible ? null : <Badge variant="warning">Ya no disponible</Badge>}
        </span>
        <span>{minutos(a.curso)}</span>
      </div>
      <TituloCurso curso={a.curso} idActividad={idActividad} />
      {a.destinatario ? <p className={styles.nota}>Para {a.destinatario.nombre}</p> : null}

      <details className={styles.avance}>
        <summary>
          {avance.length === 0
            ? 'Todavía no hay participantes'
            : `${terminaron} de ${avance.length} ${avance.length === 1 ? 'lo terminó' : 'lo terminaron'}`}
        </summary>
        <ul className={styles.personas}>
          {paginaAvance.visibles.map((p) => (
            <li key={p.idMembresia}>
              <span>{p.nombre}</span>
              {p.fechaFinalizacion ? (
                <span className={styles.terminado}>
                  Terminó el {formatoFecha(p.fechaFinalizacion)}
                  {/* Cuenta como terminado, pero quien organiza debe saber que
                      no lo hizo por esta actividad. */}
                  {p.fechaFinalizacion < a.fechaAsignacion ? ' (antes de asignarlo)' : ''}
                </span>
              ) : (
                <span className={styles.nota}>Pendiente</span>
              )}
            </li>
          ))}
        </ul>
        <Paginacion
          etiqueta={`Páginas de quién terminó ${a.curso.titulo}`}
          total={paginaAvance.total}
          tamano={paginaAvance.tamano}
          pagina={paginaAvance.pagina}
          onCambiar={paginaAvance.setPagina}
        />
      </details>

      {cambiar.isError || quitar.isError ? (
        <AvisoError mensaje={(cambiar.error ?? quitar.error)?.message ?? ''} />
      ) : null}

      {puedeConfigurar ? (
        <div className={styles.accionesTarjeta}>
          <Button
            variant="secondary"
            size="sm"
            disabled={ocupado}
            onClick={() =>
              cambiar.mutate({ idAsignacion: a.idAsignacion, requerido: !a.requerido })
            }
          >
            {a.requerido ? 'Cambiar a sugerido' : 'Cambiar a requerido'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={ocupado}
            aria-label={`Quitar «${a.curso.titulo}»${a.destinatario ? ` de ${a.destinatario.nombre}` : ''}`}
            onClick={() => setConfirmandoQuitar(true)}
          >
            Quitar
          </Button>
        </div>
      ) : null}

      <Modal
        abierto={confirmandoQuitar}
        onCerrar={() => setConfirmandoQuitar(false)}
        titulo="¿Quitar este curso?"
        descripcion={`«${a.curso.titulo}» dejará de aparecer ${a.destinatario ? `para ${a.destinatario.nombre}` : 'para todo el grupo'} en esta actividad. El avance de cada persona en el curso se queda.`}
      >
        <div className={styles.acciones}>
          <Button variant="secondary" onClick={() => setConfirmandoQuitar(false)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setConfirmandoQuitar(false)
              quitar.mutate(a.idAsignacion)
            }}
          >
            Sí, quitar
          </Button>
        </div>
      </Modal>
    </Card>
  )
}

// ---- Quien participa ----

const ETIQUETAS_ESTADO: Record<EstadoEnCurso, string> = {
  sin_empezar: 'Sin empezar',
  en_curso: 'En curso',
  terminado: 'Terminado',
}

function VistaParticipa({
  idActividad,
  formacion,
}: {
  idActividad: string
  formacion: FormacionDeActividad
}) {
  // Entrar aquí es verlos: el punto de "Formación" en el menú se apaga. Las
  // etiquetas "Nuevo" se quedan durante esta visita.
  const marcarVista = useMarcarFormacionVista(idActividad)
  const { mutate: marcar } = marcarVista
  const hayNuevos = (formacion.sinVer ?? 0) > 0
  useEffect(() => {
    if (hayNuevos) marcar()
  }, [hayNuevos, marcar])

  return (
    <>
      <div className={styles.introduccion}>
        <p>
          Los cursos que quien organiza te pide (<strong>requeridos</strong>) o te recomienda (
          <strong>sugeridos</strong>) para esta actividad.
        </p>
        <p className={styles.nota}>
          Quien organiza ve si terminaste estos cursos y cuándo; no tus respuestas ni tus
          reflexiones.
        </p>
      </div>

      {formacion.asignaciones.length === 0 ? (
        <p className={styles.nota}>Esta actividad todavía no tiene cursos para ti.</p>
      ) : (
        <ul className={styles.lista} aria-label="Mis cursos de la actividad">
          {formacion.asignaciones.map((a) => (
            <li key={a.idAsignacion}>
              <Card className={styles.tarjeta}>
                <div className={styles.meta}>
                  <span className={styles.insignias}>
                    {/* Como "Decisión nueva" en Mis propuestas, con el mismo
                        punto que encendía el menú. */}
                    {a.nuevo ? (
                      <span className={styles.nuevo}>
                        <span className={styles.puntoNuevo} aria-hidden="true" />
                        Nuevo
                      </span>
                    ) : null}
                    <EtiquetaRequerido requerido={a.requerido} />
                    {a.destinatario ? <Badge variant="neutral">Para ti</Badge> : null}
                    {a.miEstado === 'terminado' ? (
                      <Badge variant="success">
                        <span aria-hidden="true">✓ </span>Terminado
                      </Badge>
                    ) : a.miEstado ? (
                      <Badge variant="neutral">{ETIQUETAS_ESTADO[a.miEstado]}</Badge>
                    ) : null}
                  </span>
                  <span>{minutos(a.curso)}</span>
                </div>
                <TituloCurso curso={a.curso} idActividad={idActividad} />
                {a.curso.resumen ? <p className={styles.nota}>{a.curso.resumen}</p> : null}
                <div className={styles.accionesTarjeta}>
                  {a.curso.disponible ? (
                    <Link
                      to={`/cursos/${a.curso.idCurso}?actividad=${idActividad}`}
                      className={styles.enlace}
                    >
                      {a.miEstado === 'en_curso'
                        ? 'Continuar'
                        : a.miEstado === 'terminado'
                          ? 'Ver el curso'
                          : 'Ir al curso'}{' '}
                      <IconoFlecha className={styles.flecha} />
                      <span className={styles.srOnly}>: {a.curso.titulo}</span>
                    </Link>
                  ) : (
                    <span className={styles.nota}>Este curso ya no está disponible.</span>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
