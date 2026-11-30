import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Checkbox, Modal } from '../../components/ui'
import { useGuiaInicio } from './useGuiaInicio'
import styles from './GuiaInicio.module.css'

const TITULOS = ['Bienvenido a Co3', '¿Qué quieres hacer hoy?', 'Si tienes dudas'] as const

// Guía de inicio en tres pasos. El primero lleva el texto acordado en la
// reunión de noviembre; el segundo responde su pregunta ("¿Qué quieres hacer
// hoy?") y el tercero dice dónde está la ayuda. Sale en cada sesión hasta que
// la persona marca "No volver a mostrar"; "Saltar" la cierra solo esa vez.
// Elegir crear o participar no se salta el último paso: lleva ahí al terminar.
export function GuiaInicio() {
  const guia = useGuiaInicio()
  const navigate = useNavigate()
  const [paso, setPaso] = useState(0)
  const [noVolverAMostrar, setNoVolverAMostrar] = useState(false)
  const [destino, setDestino] = useState<string | null>(null)
  const { cerrar } = guia

  function elegir(ruta: string) {
    setDestino(ruta)
    setPaso(2)
  }

  function terminar() {
    cerrar(noVolverAMostrar)
    if (destino) navigate(destino)
  }

  const ultimo = paso === TITULOS.length - 1

  return (
    <Modal abierto={guia.visible} onCerrar={() => cerrar(noVolverAMostrar)} titulo={TITULOS[paso]}>
      <p className={styles.indicador}>
        Paso {paso + 1} de {TITULOS.length}
      </p>

      {paso === 0 ? (
        <>
          <p className={styles.texto}>
            Una plataforma para el aprendizaje basado en la colaboración.
          </p>
          <p className={styles.texto}>
            El trabajo en Co3 gira alrededor de las actividades colaborativas. Como usuario puedes
            crear y supervisar actividades o bien, participar en alguna actividad a la que te hayan
            invitado.
          </p>
        </>
      ) : paso === 1 ? (
        <div className={styles.opciones}>
          <button
            type="button"
            className={styles.opcion}
            onClick={() => elegir('/actividades/nueva')}
          >
            <span className={styles.opcionTitulo}>Crear una actividad</span>
            <span className={styles.opcionTexto}>Y compartir su clave.</span>
          </button>
          <button
            type="button"
            className={styles.opcion}
            onClick={() => elegir('/actividades/unirse')}
          >
            <span className={styles.opcionTitulo}>Participar</span>
            <span className={styles.opcionTexto}>Con la clave que te dieron.</span>
          </button>
        </div>
      ) : (
        <p className={styles.texto}>
          Busca el ? junto al título de cada pantalla: explica para qué sirve. Y en la Descripción
          de cada actividad verás qué se hace en la etapa en que va.
        </p>
      )}

      <div className={styles.pie}>
        <Checkbox
          label="No volver a mostrar"
          checked={noVolverAMostrar}
          onChange={(evento) => setNoVolverAMostrar(evento.target.checked)}
        />
        <div className={styles.botones}>
          <Button variant="ghost" size="sm" onClick={() => cerrar(noVolverAMostrar)}>
            {ultimo ? 'Cerrar' : 'Saltar'}
          </Button>
          <Button size="sm" onClick={ultimo ? terminar : () => setPaso(paso + 1)}>
            {ultimo
              ? destino === '/actividades/nueva'
                ? 'Crear mi actividad'
                : destino
                  ? 'Unirme con una clave'
                  : 'Empezar'
              : paso === 1
                ? 'Decido después'
                : 'Siguiente'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
