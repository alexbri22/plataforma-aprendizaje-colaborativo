import {
  LONGITUD_MAXIMA_NOMBRE_EQUIPO,
  type AccionActividad,
  type Equipo,
  type RolIntegrante,
  bitacoraHabilitada,
} from '@plataforma/shared'
import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { AppShell } from '../../components/AppShell'
import { EnlacePerfil } from '../../components/EnlacePerfil'
import {
  AvisoError,
  Button,
  Card,
  IconoCargando,
  Input,
  Paginacion,
  PanelLateral,
  rebanar,
} from '../../components/ui'
import { organizaActividad, useActividad, type Actividad } from '../actividades'
import { AsignacionManual } from './AsignacionManual'
import { BarraFormacion } from './BarraFormacion'
import { PanelAjustesFormacion } from './PanelAjustesFormacion'
import { PanelEditarEquipo } from './PanelEditarEquipo'
import { PanelIntercambio } from './PanelIntercambio'
import { ETIQUETA_FORMACION } from './etiquetas'
import { TarjetaEquipo } from './TarjetaEquipo'
import {
  useAsignarIntegranteMutation,
  useCrearEquipoMutation,
  useEditarEquipoMutation,
  useEliminarEquipoMutation,
  useEquipos,
  useIntercambiarIntegrantesMutation,
  useRetirarIntegranteMutation,
} from './useEquipos'
import styles from './PantallaEquipos.module.css'

// Personas por página en las listas largas.
const TAMANO_PAGINA = 10

function mensajeDe(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'No pudimos completar la acción. Intenta de nuevo.'
}

function rolIntegrante(rol: Actividad['rol']): RolIntegrante {
  return rol
}

// Quien puede cerrar la formación (acción 'cerrar_formacion'): avisa qué pasa
// con quienes no tienen equipo. Con la formación autogestionada la fase se
// cierra sola al completarse; esto cubre cerrarla antes.
function FormularioCrearEquipo({
  idActividad,
  seUne,
  onError,
}: {
  idActividad: string
  seUne: boolean
  onError: (mensaje: string | null) => void
}) {
  const [nombre, setNombre] = useState('')
  // Cerrado de entrada: se abre con su botón.
  const [abierto, setAbierto] = useState(false)
  const crear = useCrearEquipoMutation(idActividad)

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (nombre.trim() === '') return
    onError(null)
    crear.mutate(nombre.trim(), {
      onSuccess: () => {
        setNombre('')
        setAbierto(false)
      },
      onError: (e) => onError(mensajeDe(e)),
    })
  }

  const accion = seUne ? 'Crear equipo y unirme' : 'Crear equipo'
  if (!abierto) {
    return (
      <div>
        <Button size="sm" onClick={() => setAbierto(true)}>
          {accion}
        </Button>
      </div>
    )
  }
  return (
    <Card>
      <form className={styles.formularioCrear} onSubmit={enviar} noValidate>
        <Input
          label="Nombre del equipo"
          value={nombre}
          maxLength={LONGITUD_MAXIMA_NOMBRE_EQUIPO}
          onChange={(e) => setNombre(e.target.value)}
          autoFocus
        />
        <Button type="submit" disabled={crear.isPending || nombre.trim() === ''}>
          {accion}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={crear.isPending}
          onClick={() => {
            setNombre('')
            setAbierto(false)
          }}
        >
          Cancelar
        </Button>
      </form>
    </Card>
  )
}

// Qué hacer cuando todavía no hay equipos depende de quién mira y de cómo se
// forman: a quien participa no le sirve "usa Sugerir equipos".
function textoSinEquipos(actividad: Actividad): string {
  if (actividad.fase === 'configuracion' || actividad.fase === 'inscripcion') {
    return 'Los equipos se forman al cerrar la inscripción.'
  }
  if (actividad.fase !== 'formacion_equipos') return 'Esta actividad no tuvo equipos.'
  if (actividad.rol !== 'participante') {
    return 'Aún no hay equipos. Usa «Sugerir equipos» o crea uno con su nombre.'
  }
  return actividad.configuracion?.formacion_equipos === 'manual'
    ? 'Aún no hay equipos. Quien organiza los formará.'
    : 'Aún no hay equipos. Crea uno con su nombre o espera a que alguien lo haga.'
}

export interface PantallaEquiposProps {
  /** Dos entradas de la barra lateral sobre los mismos equipos.
   * 'conformacion' (Creación, abierta toda la actividad): armarlos, editarlos
   * y reasignar integrantes, con lo que permita la fase. 'equipos'
   * (Desarrollo): entrar a revisar el espacio de cada uno. */
  vista: 'conformacion' | 'equipos'
}

export function PantallaEquipos({ vista }: PantallaEquiposProps) {
  const { id = '' } = useParams<{ id: string }>()
  const titulo = vista === 'conformacion' ? 'Creación de equipos' : 'De equipos'
  const contexto = { idActividad: id, seccion: vista } as const
  const actividadQuery = useActividad(id)
  const equiposQuery = useEquipos(id)

  const [error, setError] = useState<string | null>(null)
  const [idEquipoEnEdicion, setIdEquipoEnEdicion] = useState<string | null>(null)
  const [errorPanel, setErrorPanel] = useState<string | null>(null)
  const [ajustesAbiertos, setAjustesAbiertos] = useState(false)
  const [paginaSinEquipo, setPaginaSinEquipo] = useState(0)

  const asignar = useAsignarIntegranteMutation(id)
  const retirar = useRetirarIntegranteMutation(id)
  const editar = useEditarEquipoMutation(id)
  const eliminar = useEliminarEquipoMutation(id)
  const intercambiar = useIntercambiarIntegrantesMutation(id)
  const [intercambioAbierto, setIntercambioAbierto] = useState(false)
  const [ajusteAbierto, setAjusteAbierto] = useState(false)
  const [errorIntercambio, setErrorIntercambio] = useState<string | null>(null)

  if (actividadQuery.isPending || equiposQuery.isPending) {
    return (
      <AppShell seccionActiva="actividades" titulo={titulo} contexto={contexto}>
        <div className={styles.cargando} role="status" aria-label="Cargando los equipos">
          <IconoCargando size={24} />
        </div>
      </AppShell>
    )
  }

  if (actividadQuery.isError || !actividadQuery.data) {
    return (
      <AppShell seccionActiva="actividades" titulo="Actividad no encontrada">
        <p className={styles.texto}>No encontramos esta actividad, o ya no formas parte de ella.</p>
      </AppShell>
    )
  }

  const actividad = actividadQuery.data
  const conformacion = vista === 'conformacion'
  // En Equipos no se edita nada: las acciones quedan en Conformación.
  const capacidades: readonly AccionActividad[] = conformacion ? (actividad.capacidades ?? []) : []
  const puede = (accion: AccionActividad) => capacidades.includes(accion)
  // Los paneles (editar un equipo, intercambiar, Ajustar equipos) se abren
  // también desde De equipos: ahí sí cuentan las capacidades de la persona.
  const puedeAjustar = (accion: AccionActividad) => (actividad.capacidades ?? []).includes(accion)

  if (equiposQuery.isError || !equiposQuery.data) {
    return (
      <AppShell seccionActiva="actividades" titulo={titulo} contexto={contexto}>
        <AvisoError mensaje="No pudimos cargar los equipos." />
      </AppShell>
    )
  }

  const { equipos, sinEquipo, idMiMembresia, limites } = equiposQuery.data
  const puedeCrear = puede('formar_equipos') || puede('elegir_equipo')
  const sinEquipoPagina = rebanar(sinEquipo, paginaSinEquipo, TAMANO_PAGINA)
  const ocupado = asignar.isPending || retirar.isPending || editar.isPending || eliminar.isPending
  const equipoEnEdicion = equipos.find((e) => e.id === idEquipoEnEdicion) ?? null
  const enFormacion = actividad.fase === 'formacion_equipos'
  // Cómo se forman los equipos se configura desde aquí, antes del desarrollo.
  const fasePrevia =
    enFormacion || actividad.fase === 'inscripcion' || actividad.fase === 'configuracion'

  const alFallar = (e: unknown) => setError(mensajeDe(e))
  const unirme = (idEquipo: string) => {
    setError(null)
    asignar.mutate({ idEquipo, idMembresia: idMiMembresia }, { onError: alFallar })
  }
  const salir = (idEquipo: string) => {
    setError(null)
    retirar.mutate({ idEquipo, idMembresia: idMiMembresia }, { onError: alFallar })
  }
  // Las acciones del panel de edición muestran su error dentro del panel.
  const alFallarEnPanel = (e: unknown) => setErrorPanel(mensajeDe(e))
  const abrirPanel = (equipo: Equipo) => {
    setErrorPanel(null)
    setIdEquipoEnEdicion(equipo.id)
  }

  // Durante la Supervisión, mover integrantes y editar un equipo se hace en
  // un panel lateral desde De equipos, sin volver a Creación.
  const conAjuste =
    !conformacion &&
    organizaActividad(actividad) &&
    (puedeAjustar('asignar_integrantes') || puedeAjustar('editar_equipo')) &&
    equipos.length > 0
  const reasignar = conAjuste ? (
    <Button
      size="sm"
      onClick={() => {
        setError(null)
        setAjusteAbierto(true)
      }}
    >
      Ajustar equipos
    </Button>
  ) : undefined
  const asignacion = (
    <AsignacionManual
      equipos={equipos}
      sinEquipo={sinEquipo}
      enFormacion={enFormacion}
      ocupado={ocupado}
      onIntercambiar={() => {
        setErrorIntercambio(null)
        setIntercambioAbierto(true)
      }}
      onAsignar={(idEquipo, idMembresia) => {
        setError(null)
        asignar.mutate({ idEquipo, idMembresia }, { onError: alFallar })
      }}
      onRetirar={(idEquipo, idMembresia) => {
        setError(null)
        retirar.mutate({ idEquipo, idMembresia }, { onError: alFallar })
      }}
    />
  )

  const panelesDeEquipo = (
    <>
      <PanelEditarEquipo
        equipo={equipoEnEdicion}
        sinEquipo={sinEquipo}
        puedeEditar={puedeAjustar('editar_equipo')}
        puedeAsignar={puedeAjustar('asignar_integrantes')}
        puedeEliminar={puede('formar_equipos')}
        enFormacion={enFormacion}
        ocupado={ocupado}
        error={errorPanel}
        onCerrar={() => setIdEquipoEnEdicion(null)}
        onGuardar={async (idEquipo, cambios) => {
          setErrorPanel(null)
          await editar.mutateAsync({ idEquipo, cambios })
        }}
        onAsignar={(idEquipo, idMembresia) => {
          setErrorPanel(null)
          asignar.mutate({ idEquipo, idMembresia }, { onError: alFallarEnPanel })
        }}
        onRetirar={(idEquipo, idMembresia) => {
          setErrorPanel(null)
          retirar.mutate({ idEquipo, idMembresia }, { onError: alFallarEnPanel })
        }}
        onEliminar={(idEquipo) => {
          setErrorPanel(null)
          eliminar.mutate(idEquipo, {
            onSuccess: () => setIdEquipoEnEdicion(null),
            onError: alFallarEnPanel,
          })
        }}
      />

      <PanelIntercambio
        abierto={intercambioAbierto}
        equipos={equipos}
        ocupado={intercambiar.isPending}
        error={errorIntercambio}
        onCerrar={() => setIntercambioAbierto(false)}
        onIntercambiar={async (idMembresiaA, idMembresiaB) => {
          setErrorIntercambio(null)
          try {
            await intercambiar.mutateAsync({ idMembresiaA, idMembresiaB })
          } catch (e) {
            setErrorIntercambio(mensajeDe(e))
            throw e
          }
        }}
      />
    </>
  )

  return (
    <AppShell
      seccionActiva="actividades"
      titulo={titulo}
      contexto={contexto}
      ayuda={vista}
      acciones={reasignar}
    >
      <div className={styles.contenido}>
        {!conformacion ? null : fasePrevia ? (
          <BarraFormacion
            idActividad={id}
            etiqueta={ETIQUETA_FORMACION[actividad.configuracion?.formacion_equipos ?? '']}
            limites={limites}
            equipos={equipos}
            numSinEquipo={sinEquipo.length}
            puedeConfigurar={puede('configurar_funciones')}
            puedePropuesta={puede('generar_propuesta_equipos')}
            puedeCerrar={puede('cerrar_formacion')}
            onConfigurar={() => setAjustesAbiertos(true)}
            onError={setError}
          />
        ) : actividad.fase === 'archivada' ? (
          <p className={styles.texto}>Actividad archivada: solo lectura.</p>
        ) : actividad.fase === 'cierre' ? (
          <p className={styles.texto}>En cierre: los equipos ya no cambian.</p>
        ) : null}

        {error ? <AvisoError mensaje={error} /> : null}

        {puedeCrear ? (
          <FormularioCrearEquipo
            idActividad={id}
            seUne={!puede('formar_equipos')}
            onError={setError}
          />
        ) : null}

        {equipos.length === 0 ? (
          <Card>
            <p className={styles.texto}>{textoSinEquipos(actividad)}</p>
          </Card>
        ) : (
          <div className={styles.rejilla}>
            {equipos.map((equipo) => (
              <TarjetaEquipo
                key={equipo.id}
                equipo={equipo}
                idMiMembresia={idMiMembresia}
                miRol={rolIntegrante(actividad.rol)}
                capacidades={capacidades}
                limites={limites}
                enFormacion={enFormacion}
                bitacorasHabilitadas={bitacoraHabilitada(
                  actividad.configuracion?.bitacora_individual,
                )}
                ocupado={ocupado}
                conEspacio={!conformacion}
                onUnirme={unirme}
                onSalir={salir}
                onEditar={abrirPanel}
              />
            ))}
          </div>
        )}

        {puede('asignar_integrantes') && equipos.length > 0 ? (
          asignacion
        ) : sinEquipo.length > 0 ? (
          <Card className={styles.seccion}>
            <h2 className={styles.tituloSeccion}>Sin equipo ({sinEquipo.length})</h2>
            <ul className={styles.lista}>
              {sinEquipoPagina.visibles.map((persona) => (
                <li key={persona.idMembresia} className={styles.persona}>
                  <EnlacePerfil idUsuario={persona.idUsuario}>{persona.nombre}</EnlacePerfil>
                  {persona.idMembresia === idMiMembresia ? ' (tú)' : ''}
                </li>
              ))}
            </ul>
            <Paginacion
              etiqueta="Personas sin equipo"
              total={sinEquipo.length}
              tamano={TAMANO_PAGINA}
              pagina={sinEquipoPagina.pagina}
              onCambiar={setPaginaSinEquipo}
            />
          </Card>
        ) : null}
      </div>

      {conAjuste ? (
        <PanelLateral
          abierto={ajusteAbierto}
          titulo="Ajustar equipos"
          onCerrar={() => setAjusteAbierto(false)}
        >
          <div className={styles.ajuste}>
            {error ? <AvisoError mensaje={error} /> : null}
            {puedeAjustar('editar_equipo') ? (
              <section className={styles.ajusteSeccion} aria-labelledby="ajuste-equipos">
                <h3 id="ajuste-equipos" className={styles.tituloSeccion}>
                  Equipos
                </h3>
                <ul className={styles.listaAjuste}>
                  {equipos.map((equipo) => (
                    <li key={equipo.id} className={styles.filaAjuste}>
                      <span className={styles.nombreAjuste}>
                        {equipo.nombre}
                        <span className={styles.texto}>
                          {' '}
                          · {equipo.integrantes.length}{' '}
                          {equipo.integrantes.length === 1 ? 'integrante' : 'integrantes'}
                        </span>
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={ocupado}
                        onClick={() => abrirPanel(equipo)}
                      >
                        Editar
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {puedeAjustar('asignar_integrantes') ? asignacion : null}
          </div>
          {/* Dentro del panel: editar un equipo o intercambiar personas se
              abre como una vista de Ajustar equipos, no encima. */}
          {panelesDeEquipo}
        </PanelLateral>
      ) : null}

      {conAjuste && ajusteAbierto ? null : panelesDeEquipo}

      <PanelAjustesFormacion
        abierto={ajustesAbiertos}
        actividad={actividad}
        onCerrar={() => setAjustesAbiertos(false)}
      />
    </AppShell>
  )
}
