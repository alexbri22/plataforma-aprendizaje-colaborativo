import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { AppShell } from '../../components/AppShell'
import { EnlacePerfil } from '../../components/EnlacePerfil'
import {
  AvisoError,
  Badge,
  Button,
  Input,
  Paginacion,
  Select,
  Table,
  TableCell,
  TableHeaderCell,
  TableRow,
} from '../../components/ui'
import { useSesion } from '../cuentas'
import { useValorDiferido } from '../formacion'
import { ModalEstadoCuenta } from './ModalEstadoCuenta'
import { ModalRestablecerContrasena } from './ModalRestablecerContrasena'
import { SolicitudesNombre } from './SolicitudesNombre'
import { listarCuentas, type CuentaAdmin, type EstadoCuenta } from './api'
import { leerPagina } from './leerPagina'
import styles from './PantallaCuentas.module.css'

const FORMATO_FECHA = new Intl.DateTimeFormat('es-MX', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
})

function leerEstado(valor: string | null): EstadoCuenta | undefined {
  return valor === 'activa' || valor === 'desactivada' ? valor : undefined
}

function nombreCompleto(cuenta: CuentaAdmin): string {
  return `${cuenta.nombre} ${cuenta.apellidoPaterno} ${cuenta.apellidoMaterno}`
}

export function PantallaCuentas() {
  const [cuentaEnReset, setCuentaEnReset] = useState<CuentaAdmin | null>(null)
  const [cuentaEnEstado, setCuentaEnEstado] = useState<CuentaAdmin | null>(null)
  // La propia cuenta no se puede desactivar (ADM-02): su fila no ofrece el botón.
  const { usuario } = useSesion()

  // La página, la búsqueda y el estado viven en la URL (?pagina=2&q=ana):
  // sobreviven a recargar y a volver desde el perfil de alguien.
  const [parametros, setParametros] = useSearchParams()
  const pagina = leerPagina(parametros.get('pagina'))
  const estado = leerEstado(parametros.get('estado'))
  const textoEnUrl = parametros.get('q') ?? ''
  const [busqueda, setBusqueda] = useState(textoEnUrl)
  // Si la búsqueda de la URL cambia por fuera del campo (Atrás, Adelante), el
  // campo la sigue: lo que se ve escrito es siempre el criterio de la tabla.
  // Se ajusta durante el render, no en un efecto, para no pintar antes el
  // criterio viejo. Al cambiar el borrador también se reinicia la espera del
  // debounce, así que una búsqueda pendiente no pisa la URL restaurada.
  const [qVisto, setQVisto] = useState(textoEnUrl)
  if (textoEnUrl !== qVisto) {
    setQVisto(textoEnUrl)
    if (busqueda.trim() !== textoEnUrl) setBusqueda(textoEnUrl)
  }
  const texto = useValorDiferido(busqueda.trim())

  // Cambiar los filtros vuelve a la primera página.
  function cambiarFiltros(cambios: { q?: string; estado?: EstadoCuenta | undefined }) {
    const nuevos = new URLSearchParams()
    const q = 'q' in cambios ? cambios.q : textoEnUrl
    const e = 'estado' in cambios ? cambios.estado : estado
    if (q) nuevos.set('q', q)
    if (e) nuevos.set('estado', e)
    setParametros(nuevos, { replace: true })
  }

  useEffect(() => {
    if (texto !== textoEnUrl) cambiarFiltros({ q: texto })
    // Solo cuando termina de escribir; cambiarFiltros lee la URL vigente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto])

  function irAPagina(nueva: number) {
    const nuevos = new URLSearchParams(parametros)
    if (nueva === 1) nuevos.delete('pagina')
    else nuevos.set('pagina', String(nueva))
    setParametros(nuevos)
    window.scrollTo({ top: 0 })
  }

  const { data, isPending, isError, error, isPlaceholderData } = useQuery({
    queryKey: ['admin', 'cuentas', { pagina, texto: textoEnUrl, estado }],
    queryFn: () => listarCuentas({ pagina, texto: textoEnUrl || undefined, estado }),
    // Mientras llega la página nueva se queda la anterior, atenuada: la tabla
    // no parpadea ni salta.
    placeholderData: keepPreviousData,
    retry: false,
  })
  const hayFiltros = Boolean(textoEnUrl || estado)

  return (
    <AppShell seccionActiva="cuentas" titulo="Cuentas">
      <div className={styles.contenido}>
        <p className={styles.subtitulo}>
          Todas las cuentas registradas en la plataforma y su estado.
        </p>

        <SolicitudesNombre />

        <div className={styles.controles}>
          <div className={styles.buscador}>
            <Input
              label="Buscar cuentas"
              type="search"
              placeholder="Nombre, apellido o correo"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <div className={styles.filtroEstado}>
            <Select
              label="Estado"
              value={estado ?? ''}
              onChange={(e) => cambiarFiltros({ estado: leerEstado(e.target.value) })}
            >
              <option value="">Todas</option>
              <option value="activa">Activas</option>
              <option value="desactivada">Desactivadas</option>
            </Select>
          </div>
        </div>

        {isPending ? (
          <p role="status" className={styles.estadoTexto}>
            Cargando cuentas…
          </p>
        ) : isError ? (
          <AvisoError
            mensaje={error instanceof Error ? error.message : 'No pudimos cargar las cuentas.'}
          />
        ) : data.paginacion.total === 0 ? (
          <div className={styles.vacio} role="status">
            <p className={styles.estadoTexto}>
              {hayFiltros
                ? 'No encontramos cuentas con esos criterios.'
                : 'Todavía no hay cuentas registradas.'}
            </p>
            {hayFiltros ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setBusqueda('')
                  setParametros({}, { replace: true })
                }}
              >
                Quitar filtros
              </Button>
            ) : null}
          </div>
        ) : data.usuarios.length === 0 ? (
          // La página de la URL ya no existe (alguien recargó tras un cambio):
          // a la última que sí hay.
          <Navigate
            to={`?${new URLSearchParams({
              ...Object.fromEntries(parametros),
              pagina: String(Math.max(1, data.paginacion.totalPaginas)),
            })}`}
            replace
          />
        ) : (
          <>
            <Table
              caption="Cuentas registradas"
              className={isPlaceholderData ? styles.actualizando : undefined}
            >
              <thead>
                <TableRow>
                  <TableHeaderCell>Nombre</TableHeaderCell>
                  <TableHeaderCell>Correo</TableHeaderCell>
                  <TableHeaderCell>Tipo</TableHeaderCell>
                  <TableHeaderCell>Estado</TableHeaderCell>
                  <TableHeaderCell>Registro</TableHeaderCell>
                  <TableHeaderCell>
                    <span className={styles.encabezadoAccion}>Acciones</span>
                  </TableHeaderCell>
                </TableRow>
              </thead>
              <tbody>
                {data.usuarios.map((cuenta) => (
                  <TableRow key={cuenta.idUsuario}>
                    <TableCell>
                      <EnlacePerfil idUsuario={cuenta.idUsuario}>
                        {nombreCompleto(cuenta)}
                      </EnlacePerfil>
                    </TableCell>
                    <TableCell>{cuenta.correo}</TableCell>
                    <TableCell>
                      {cuenta.tipoCuenta === 'administrador' ? 'Administrador' : 'Usuario'}
                    </TableCell>
                    <TableCell>
                      {cuenta.estadoCuenta === 'activa' ? (
                        <Badge variant="success">Activa</Badge>
                      ) : (
                        <Badge variant="neutral">Desactivada</Badge>
                      )}
                    </TableCell>
                    <TableCell>{FORMATO_FECHA.format(new Date(cuenta.fechaRegistro))}</TableCell>
                    <TableCell className={styles.celdaAccion}>
                      {cuenta.idUsuario === usuario?.idUsuario ? null : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setCuentaEnEstado(cuenta)}
                          aria-label={`${cuenta.estadoCuenta === 'activa' ? 'Desactivar' : 'Activar'} la cuenta de ${nombreCompleto(cuenta)}`}
                        >
                          {cuenta.estadoCuenta === 'activa' ? 'Desactivar' : 'Activar'}
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setCuentaEnReset(cuenta)}
                      >
                        Restablecer contraseña
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </tbody>
            </Table>
            {/* Paginacion (DESIGN.md) cuenta páginas desde 0; la API desde 1. */}
            <Paginacion
              etiqueta="Páginas de cuentas"
              total={data.paginacion.total}
              tamano={data.paginacion.porPagina}
              pagina={data.paginacion.pagina - 1}
              onCambiar={(p) => irAPagina(p + 1)}
            />
          </>
        )}
      </div>

      {/* key por cuenta: al abrir el modal para otra persona (o reabrirlo tras
          un restablecimiento) remonta con estado y mutación frescos. */}
      <ModalEstadoCuenta
        key={
          cuentaEnEstado ? `${cuentaEnEstado.idUsuario}-${cuentaEnEstado.estadoCuenta}` : 'cerrado'
        }
        cuenta={cuentaEnEstado}
        onCerrar={() => setCuentaEnEstado(null)}
      />
      <ModalRestablecerContrasena
        key={cuentaEnReset?.idUsuario ?? 'cerrado'}
        cuenta={cuentaEnReset}
        onCerrar={() => setCuentaEnReset(null)}
      />
    </AppShell>
  )
}
