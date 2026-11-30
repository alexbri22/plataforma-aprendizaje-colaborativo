import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { AvisoError, Button, Modal, useLlevarAlPrimerError } from '../../components/ui'
import { ErrorAdmin, cambiarEstadoCuenta, type CuentaAdmin } from './api'
import styles from './ModalRestablecerContrasena.module.css'

interface ModalEstadoCuentaProps {
  /** La cuenta a activar o desactivar; null cuando el modal está cerrado. */
  cuenta: CuentaAdmin | null
  onCerrar: () => void
}

function nombreCompleto(cuenta: CuentaAdmin): string {
  return `${cuenta.nombre} ${cuenta.apellidoPaterno} ${cuenta.apellidoMaterno}`
}

/**
 * Confirmación para activar o desactivar una cuenta (ADM-02). Dice qué pasa
 * antes de hacerlo: desactivar cierra sus sesiones y le impide entrar, pero no
 * borra nada; activarla le devuelve el acceso con su contraseña de siempre.
 */
export function ModalEstadoCuenta({ cuenta, onCerrar }: ModalEstadoCuentaProps) {
  const queryClient = useQueryClient()
  const desactivar = cuenta?.estadoCuenta === 'activa'
  const mutacion = useMutation({
    mutationFn: () => cambiarEstadoCuenta(cuenta!.idUsuario, desactivar ? 'desactivada' : 'activa'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'cuentas'] }),
  })

  const contenido = useRef<HTMLDivElement>(null)
  useLlevarAlPrimerError(contenido, mutacion.error)

  if (!cuenta) return null
  const nombre = nombreCompleto(cuenta)

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={desactivar ? 'Desactivar cuenta' : 'Activar cuenta'}
      descripcion={
        mutacion.isSuccess ? undefined : desactivar ? (
          <>
            <strong>{nombre}</strong> ({cuenta.correo}) no podrá entrar y sus sesiones abiertas se
            cerrarán. No se borra nada: sus actividades, su progreso y lo que escribió se conservan,
            y puedes activarla de nuevo cuando quieras.
          </>
        ) : (
          <>
            <strong>{nombre}</strong> ({cuenta.correo}) podrá volver a entrar con su contraseña de
            siempre.
          </>
        )
      }
    >
      {mutacion.isSuccess ? (
        <div className={styles.exito}>
          <p role="status" className={styles.exitoTexto}>
            {desactivar ? 'Cuenta desactivada.' : 'Cuenta activada.'}
          </p>
          <div className={styles.acciones}>
            <Button type="button" onClick={onCerrar}>
              Listo
            </Button>
          </div>
        </div>
      ) : (
        <div ref={contenido} className={styles.formulario}>
          {mutacion.isError ? (
            <AvisoError
              mensaje={
                mutacion.error instanceof ErrorAdmin
                  ? mutacion.error.message
                  : 'No pudimos cambiar el estado de la cuenta. Intenta de nuevo.'
              }
            />
          ) : null}
          <div className={styles.acciones}>
            <Button variant="secondary" type="button" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant={desactivar ? 'danger' : 'primary'}
              disabled={mutacion.isPending}
              onClick={() => mutacion.mutate()}
            >
              {desactivar ? 'Sí, desactivar' : 'Sí, activar'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
