import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Checkbox, Modal } from '../../components/ui'
import { useGuiaInicio } from './useGuiaInicio'
import styles from './GuiaInicio.module.css'

// Guía de inicio (texto acordado en la reunión de noviembre). Sale en cada
// sesión hasta que la persona marca "No volver a mostrar"; las dos opciones
// responden a "¿Qué quieres hacer hoy?" y llevan directo a crear o a unirse.
export function GuiaInicio() {
  const guia = useGuiaInicio()
  const navigate = useNavigate()
  const [noVolverAMostrar, setNoVolverAMostrar] = useState(false)
  const { cerrar } = guia

  function ir(ruta: string) {
    cerrar(noVolverAMostrar)
    navigate(ruta)
  }

  return (
    <Modal
      abierto={guia.visible}
      onCerrar={() => cerrar(noVolverAMostrar)}
      titulo="Bienvenido a Co3"
    >
      <p className={styles.texto}>
        Una plataforma para el aprendizaje basado en la colaboración.
      </p>
      <p className={styles.texto}>
        El trabajo en Co3 gira alrededor de las actividades colaborativas. Como usuario puedes
        crear y supervisar actividades o bien, participar en alguna actividad a la que te hayan
        invitado. ¿Qué quieres hacer hoy?
      </p>

      <div className={styles.opciones}>
        <button type="button" className={styles.opcion} onClick={() => ir('/actividades/nueva')}>
          <span className={styles.opcionTitulo}>Crear una actividad</span>
          <span className={styles.opcionTexto}>Y compartir su clave.</span>
        </button>
        <button type="button" className={styles.opcion} onClick={() => ir('/actividades/unirse')}>
          <span className={styles.opcionTitulo}>Participar</span>
          <span className={styles.opcionTexto}>Con la clave que te dieron.</span>
        </button>
      </div>

      <div className={styles.pie}>
        <Checkbox
          label="No volver a mostrar"
          checked={noVolverAMostrar}
          onChange={(evento) => setNoVolverAMostrar(evento.target.checked)}
        />
        <Button variant="ghost" size="sm" onClick={() => cerrar(noVolverAMostrar)}>
          Cerrar
        </Button>
      </div>
    </Modal>
  )
}
