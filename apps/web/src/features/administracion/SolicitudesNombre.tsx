import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EnlacePerfil } from '../../components/EnlacePerfil'
import { AvisoError, Button, Card, Paginacion } from '../../components/ui'
import { ModalRechazarSolicitud } from './ModalRechazarSolicitud'
import { aprobarSolicitudNombre, listarSolicitudesNombre, type SolicitudNombreAdmin } from './api'
import styles from './SolicitudesNombre.module.css'

const CLAVE_SOLICITUDES_NOMBRE = ['admin', 'solicitudes-nombre'] as const

/** Las solicitudes llegan de otras sesiones: la lista se relee sola para que
 * aparezcan sin recargar la página. */
const INTERVALO_SOLICITUDES_MS = 2000

/** Pocas por página: la tarjeta va arriba de la tabla de cuentas y no debe
 * empujarla fuera de la vista. */
const POR_PAGINA_SOLICITUDES = 5

const FORMATO_FECHA = new Intl.DateTimeFormat('es-MX', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
})

function nombreCompleto(n: { nombre: string; apellidoPaterno: string; apellidoMaterno: string }) {
  return `${n.nombre} ${n.apellidoPaterno} ${n.apellidoMaterno}`
}

/**
 * Solicitudes de cambio de nombre pendientes (docs/diseno-desarrollo-nucleo.md
 * §6.3), arriba de la tabla de cuentas. No ocupa lugar si no hay ninguna.
 */
export function SolicitudesNombre() {
  const queryClient = useQueryClient()
  const [enRechazo, setEnRechazo] = useState<SolicitudNombreAdmin | null>(null)
  const [pagina, setPagina] = useState(1)

  const solicitudes = useQuery({
    queryKey: [...CLAVE_SOLICITUDES_NOMBRE, { pagina }],
    queryFn: () => listarSolicitudesNombre(pagina, POR_PAGINA_SOLICITUDES),
    placeholderData: keepPreviousData,
    retry: false,
    refetchInterval: INTERVALO_SOLICITUDES_MS,
  })

  // Al resolver la última solicitud de una página, esa página queda vacía:
  // se pasa a la última que sí tiene. Se ajusta durante el render (no en un
  // efecto) para no pintar antes la tarjeta vacía.
  const totalPaginas = Math.max(1, solicitudes.data?.paginacion.totalPaginas ?? 1)
  if (!solicitudes.isPlaceholderData && pagina > totalPaginas) setPagina(totalPaginas)

  // Invalida ['admin'] y no solo las solicitudes: aprobar cambia el nombre que
  // muestra la tabla de cuentas. También tras un error: si la persona canceló
  // o reemplazó la solicitud, la lista releída ya no la trae.
  const aprobar = useMutation({
    mutationFn: (idSolicitud: string) => aprobarSolicitudNombre(idSolicitud),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  })

  const pendientes = solicitudes.data?.solicitudes ?? []
  const total = solicitudes.data?.paginacion.total ?? 0

  // Otro administrador pudo aprobar una solicitud desde su navegador: si la
  // lista sondeada cambia, la tabla de cuentas se relee para mostrar el nombre
  // nuevo. Gracias al structural sharing de TanStack Query, `data` solo cambia
  // de referencia cuando cambia el contenido, no en cada vuelta del sondeo.
  // La respuesta completa, con su paginación: si otro administrador aprueba
  // una solicitud de otra página, estas filas no cambian, pero el total sí.
  const datos = solicitudes.data
  const anteriores = useRef(datos)
  useEffect(() => {
    if (anteriores.current && anteriores.current !== datos) {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cuentas'] })
    }
    anteriores.current = datos
  }, [datos, queryClient])

  // Estable: el Modal no debe ver un callback nuevo en cada vuelta del sondeo.
  const cerrarRechazo = useCallback(() => setEnRechazo(null), [])

  // Los errores y el modal quedan fuera de la tarjeta: si resolver la última
  // solicitud falla porque ya no estaba pendiente, la lista releída queda
  // vacía y la tarjeta desaparece, pero el error y el modal abierto siguen.
  return (
    <>
      {solicitudes.isError ? <AvisoError mensaje={solicitudes.error.message} /> : null}
      {aprobar.isError ? <AvisoError mensaje={aprobar.error.message} /> : null}
      {total > 0 ? (
        <section aria-labelledby="titulo-solicitudes-nombre">
          <Card className={styles.tarjeta}>
            <h2 id="titulo-solicitudes-nombre" className={styles.titulo}>
              Solicitudes de cambio de nombre ({total})
            </h2>
            <ul className={styles.lista}>
              {pendientes.map((solicitud) => {
                const solicitado = nombreCompleto(solicitud.solicitado)
                const ocupada = aprobar.isPending && aprobar.variables === solicitud.idSolicitud
                return (
                  <li key={solicitud.idSolicitud} className={styles.solicitud}>
                    <div className={styles.datos}>
                      <p className={styles.cambio}>
                        <EnlacePerfil idUsuario={solicitud.usuario.idUsuario}>
                          {nombreCompleto(solicitud.usuario)}
                        </EnlacePerfil>
                        <span aria-hidden="true"> → </span>
                        <span className={styles.srOnly}> pide cambiar su nombre a </span>
                        <strong>{solicitado}</strong>
                      </p>
                      <p className={styles.detalle}>
                        {solicitud.usuario.correo} ·{' '}
                        {FORMATO_FECHA.format(new Date(solicitud.creadaEn))}
                      </p>
                    </div>
                    <div className={styles.acciones}>
                      <Button
                        size="sm"
                        disabled={aprobar.isPending}
                        onClick={() => aprobar.mutate(solicitud.idSolicitud)}
                        aria-label={`Aprobar el cambio a ${solicitado}`}
                      >
                        {ocupada ? 'Aprobando…' : 'Aprobar'}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={aprobar.isPending}
                        onClick={() => setEnRechazo(solicitud)}
                        aria-label={`Rechazar el cambio a ${solicitado}`}
                      >
                        Rechazar
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
            {/* Paginacion (DESIGN.md) cuenta páginas desde 0; la API desde 1. */}
            <Paginacion
              etiqueta="Páginas de solicitudes de cambio de nombre"
              total={total}
              tamano={POR_PAGINA_SOLICITUDES}
              pagina={pagina - 1}
              onCambiar={(p) => setPagina(p + 1)}
            />
          </Card>
        </section>
      ) : null}

      {/* key por solicitud: cada apertura empieza con el motivo vacío. */}
      <ModalRechazarSolicitud
        key={enRechazo?.idSolicitud ?? 'cerrado'}
        solicitud={enRechazo}
        onCerrar={cerrarRechazo}
      />
    </>
  )
}
