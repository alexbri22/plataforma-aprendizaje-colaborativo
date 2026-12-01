import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { obtenerSesionActual } from '../cuentas/api'
import { PantallaCuentas } from './PantallaCuentas'
import {
  ErrorAdmin,
  aprobarSolicitudNombre,
  cambiarEstadoCuenta,
  listarCuentas,
  listarSolicitudesNombre,
  rechazarSolicitudNombre,
  restablecerContrasena,
  type CuentaAdmin,
  type SolicitudNombreAdmin,
} from './api'

vi.mock('./api', async () => {
  const real = await vi.importActual<typeof import('./api')>('./api')
  return {
    ...real,
    listarCuentas: vi.fn(),
    cambiarEstadoCuenta: vi.fn(),
    restablecerContrasena: vi.fn(),
    listarSolicitudesNombre: vi.fn(),
    aprobarSolicitudNombre: vi.fn(),
    rechazarSolicitudNombre: vi.fn(),
  }
})

vi.mock('../cuentas/api', async () => {
  const real = await vi.importActual<typeof import('../cuentas/api')>('../cuentas/api')
  return { ...real, obtenerSesionActual: vi.fn(() => Promise.resolve(null)) }
})

const CUENTA_ACTIVA: CuentaAdmin = {
  idUsuario: 'u1',
  nombre: 'Ada',
  apellidoPaterno: 'Lovelace',
  apellidoMaterno: 'Byron',
  correo: 'ada@ejemplo.com',
  tipoCuenta: 'usuario',
  estadoCuenta: 'activa',
  fechaRegistro: '2026-01-15T10:00:00.000Z',
}

const CUENTA_DESACTIVADA: CuentaAdmin = {
  ...CUENTA_ACTIVA,
  idUsuario: 'u2',
  nombre: 'Alan',
  apellidoPaterno: 'Turing',
  apellidoMaterno: 'Mathison',
  correo: 'alan@ejemplo.com',
  estadoCuenta: 'desactivada',
}

const SOLICITUD: SolicitudNombreAdmin = {
  idSolicitud: 's1',
  creadaEn: '2026-11-02T10:00:00.000Z',
  solicitado: { nombre: 'Ada', apellidoPaterno: 'King', apellidoMaterno: 'Byron' },
  usuario: {
    idUsuario: 'u1',
    nombre: 'Ada',
    apellidoPaterno: 'Lovelace',
    apellidoMaterno: 'Byron',
    correo: 'ada@ejemplo.com',
  },
}

// La API responde una página: los elementos y su paginación.
function paginaDe(usuarios: CuentaAdmin[], pagina = 1, total = usuarios.length) {
  return {
    usuarios,
    paginacion: { pagina, porPagina: 20, total, totalPaginas: Math.ceil(total / 20) },
  }
}

function solicitudesDe(solicitudes: SolicitudNombreAdmin[]) {
  const total = solicitudes.length
  return {
    solicitudes,
    paginacion: { pagina: 1, porPagina: 5, total, totalPaginas: Math.ceil(total / 5) },
  }
}

function renderPantalla() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PantallaCuentas />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('PantallaCuentas', () => {
  beforeEach(() => {
    vi.mocked(listarCuentas).mockReset()
    vi.mocked(restablecerContrasena).mockReset()
    vi.mocked(listarSolicitudesNombre).mockReset().mockResolvedValue(solicitudesDe([]))
    vi.mocked(aprobarSolicitudNombre).mockReset()
    vi.mocked(rechazarSolicitudNombre).mockReset()
    vi.mocked(cambiarEstadoCuenta).mockReset()
  })

  it('sin solicitudes de cambio de nombre no muestra la sección', async () => {
    vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
    renderPantalla()

    await screen.findByRole('link', { name: 'Ada Lovelace Byron' })
    expect(screen.queryByText(/Solicitudes de cambio de nombre/)).not.toBeInTheDocument()
  })

  it('aprueba una solicitud de cambio de nombre y vuelve a cargar', async () => {
    vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
    vi.mocked(listarSolicitudesNombre).mockResolvedValue(solicitudesDe([SOLICITUD]))
    vi.mocked(aprobarSolicitudNombre).mockResolvedValue(undefined)
    const usuario = userEvent.setup()
    renderPantalla()

    expect(
      await screen.findByRole('heading', { name: 'Solicitudes de cambio de nombre (1)' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Ada King Byron')).toBeInTheDocument()

    vi.mocked(listarSolicitudesNombre).mockResolvedValue(solicitudesDe([]))
    await usuario.click(screen.getByRole('button', { name: 'Aprobar el cambio a Ada King Byron' }))

    expect(aprobarSolicitudNombre).toHaveBeenCalledWith('s1')
    await waitFor(() =>
      expect(screen.queryByText(/Solicitudes de cambio de nombre/)).not.toBeInTheDocument(),
    )
  })

  it('si la solicitud ya no estaba pendiente, el error sigue a la vista aunque la lista se vacíe', async () => {
    vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
    vi.mocked(listarSolicitudesNombre).mockResolvedValue(solicitudesDe([SOLICITUD]))
    vi.mocked(aprobarSolicitudNombre).mockRejectedValue(
      new ErrorAdmin('Esta solicitud ya no está pendiente.'),
    )
    const usuario = userEvent.setup()
    renderPantalla()

    vi.mocked(listarSolicitudesNombre).mockResolvedValue(solicitudesDe([]))
    await usuario.click(
      await screen.findByRole('button', { name: 'Aprobar el cambio a Ada King Byron' }),
    )

    await waitFor(() =>
      expect(screen.queryByText(/Solicitudes de cambio de nombre/)).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Esta solicitud ya no está pendiente.')
  })

  it('si otro administrador resuelve una solicitud, la tabla de cuentas se relee', async () => {
    vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
    vi.mocked(listarSolicitudesNombre).mockResolvedValue(solicitudesDe([SOLICITUD]))
    renderPantalla()

    await screen.findByRole('heading', { name: 'Solicitudes de cambio de nombre (1)' })
    expect(listarCuentas).toHaveBeenCalledTimes(1)

    vi.mocked(listarSolicitudesNombre).mockResolvedValue(solicitudesDe([]))
    await waitFor(() => expect(listarCuentas).toHaveBeenCalledTimes(2), { timeout: 4000 })
  })

  it('rechaza una solicitud con motivo', async () => {
    vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
    vi.mocked(listarSolicitudesNombre).mockResolvedValue(solicitudesDe([SOLICITUD]))
    vi.mocked(rechazarSolicitudNombre).mockResolvedValue(undefined)
    const usuario = userEvent.setup()
    renderPantalla()

    await usuario.click(
      await screen.findByRole('button', { name: 'Rechazar el cambio a Ada King Byron' }),
    )
    const dialogo = screen.getByRole('dialog', { name: 'Rechazar cambio de nombre' })
    await usuario.type(
      within(dialogo).getByLabelText(/Motivo/),
      '  Usa tu nombre como aparece en tu identificación.  ',
    )
    await usuario.click(within(dialogo).getByRole('button', { name: 'Rechazar solicitud' }))

    expect(rechazarSolicitudNombre).toHaveBeenCalledWith(
      's1',
      'Usa tu nombre como aparece en tu identificación.',
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('lista las cuentas con su estado', async () => {
    vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA, CUENTA_DESACTIVADA]))
    renderPantalla()

    expect(await screen.findByRole('link', { name: 'Ada Lovelace Byron' })).toHaveAttribute(
      'href',
      '/usuarios/u1',
    )
    expect(screen.getByText('ada@ejemplo.com')).toBeInTheDocument()
    expect(screen.getByText('Activa')).toBeInTheDocument()
    expect(screen.getByText('Alan Turing Mathison')).toBeInTheDocument()
    expect(screen.getByText('Desactivada')).toBeInTheDocument()
  })

  it('muestra un aviso cuando la carga falla', async () => {
    vi.mocked(listarCuentas).mockRejectedValue(new ErrorAdmin('No pudimos cargar las cuentas.'))
    renderPantalla()

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar las cuentas.')
  })

  it('restablece la contraseña de una cuenta y confirma el resultado', async () => {
    vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
    vi.mocked(restablecerContrasena).mockResolvedValue(undefined)
    renderPantalla()

    await userEvent.click(await screen.findByRole('button', { name: 'Restablecer contraseña' }))

    const dialogo = screen.getByRole('dialog')
    await userEvent.type(within(dialogo).getByLabelText('Nueva contraseña'), 'contrasena-nueva')
    await userEvent.type(within(dialogo).getByLabelText('Confirmar contraseña'), 'contrasena-nueva')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Restablecer contraseña' }))

    await waitFor(() =>
      expect(restablecerContrasena).toHaveBeenCalledWith('u1', 'contrasena-nueva'),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Contraseña restablecida')
  })

  it('valida longitud mínima y coincidencia sin llamar al servidor', async () => {
    vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
    renderPantalla()

    await userEvent.click(await screen.findByRole('button', { name: 'Restablecer contraseña' }))
    const dialogo = screen.getByRole('dialog')

    // Demasiado corta.
    await userEvent.type(within(dialogo).getByLabelText('Nueva contraseña'), 'corta')
    await userEvent.type(within(dialogo).getByLabelText('Confirmar contraseña'), 'corta')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Restablecer contraseña' }))
    expect(
      await within(dialogo).findByText('La contraseña debe tener al menos 8 caracteres.'),
    ).toBeInTheDocument()
    // El popup lleva el foco al campo en rojo.
    expect(within(dialogo).getByLabelText('Nueva contraseña')).toHaveFocus()

    // Longitud válida pero sin coincidir.
    await userEvent.clear(within(dialogo).getByLabelText('Nueva contraseña'))
    await userEvent.type(within(dialogo).getByLabelText('Nueva contraseña'), 'contrasena-larga')
    await userEvent.type(within(dialogo).getByLabelText('Confirmar contraseña'), '-distinta')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Restablecer contraseña' }))
    expect(await within(dialogo).findByText('Las contraseñas no coinciden.')).toBeInTheDocument()
    expect(within(dialogo).getByLabelText('Confirmar contraseña')).toHaveFocus()

    expect(restablecerContrasena).not.toHaveBeenCalled()
  })

  // ADM-02 (incremento 7 de Formación).
  describe('activar y desactivar cuentas', () => {
    it('desactivar pide confirmación, explica el efecto y vuelve a cargar la tabla', async () => {
      const user = userEvent.setup()
      vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
      vi.mocked(cambiarEstadoCuenta).mockResolvedValue({
        ...CUENTA_ACTIVA,
        estadoCuenta: 'desactivada',
      })
      renderPantalla()

      await user.click(
        await screen.findByRole('button', { name: 'Desactivar la cuenta de Ada Lovelace Byron' }),
      )
      const dialogo = screen.getByRole('dialog', { name: 'Desactivar cuenta' })
      expect(within(dialogo).getByText(/No se borra nada/)).toBeInTheDocument()
      expect(cambiarEstadoCuenta).not.toHaveBeenCalled()

      await user.click(within(dialogo).getByRole('button', { name: 'Sí, desactivar' }))
      expect(cambiarEstadoCuenta).toHaveBeenCalledWith('u1', 'desactivada')
      expect(await within(dialogo).findByText('Cuenta desactivada.')).toBeInTheDocument()
      await waitFor(() => expect(listarCuentas).toHaveBeenCalledTimes(2))
    })

    it('una cuenta desactivada se puede activar', async () => {
      const user = userEvent.setup()
      vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_DESACTIVADA]))
      vi.mocked(cambiarEstadoCuenta).mockResolvedValue({
        ...CUENTA_DESACTIVADA,
        estadoCuenta: 'activa',
      })
      renderPantalla()

      await user.click(
        await screen.findByRole('button', { name: 'Activar la cuenta de Alan Turing Mathison' }),
      )
      await user.click(screen.getByRole('button', { name: 'Sí, activar' }))
      expect(cambiarEstadoCuenta).toHaveBeenCalledWith('u2', 'activa')
    })

    it('si falla, lo dice sin cerrar el diálogo', async () => {
      const user = userEvent.setup()
      vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
      vi.mocked(cambiarEstadoCuenta).mockRejectedValue(
        new ErrorAdmin('Tu cuenta ya no puede administrar cuentas.'),
      )
      renderPantalla()

      await user.click(
        await screen.findByRole('button', { name: 'Desactivar la cuenta de Ada Lovelace Byron' }),
      )
      await user.click(screen.getByRole('button', { name: 'Sí, desactivar' }))
      expect(
        await screen.findByText('Tu cuenta ya no puede administrar cuentas.'),
      ).toBeInTheDocument()
      expect(screen.getByRole('dialog', { name: 'Desactivar cuenta' })).toBeInTheDocument()
    })

    it('la propia cuenta no ofrece desactivarse', async () => {
      vi.mocked(obtenerSesionActual).mockResolvedValueOnce({
        idUsuario: 'u1',
        nombre: 'Ada',
        apellidoPaterno: 'Lovelace',
        apellidoMaterno: 'Byron',
        correo: 'ada@ejemplo.com',
        tipoCuenta: 'administrador',
        fotoUrl: null,
      })
      vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA, CUENTA_DESACTIVADA]))
      renderPantalla()

      expect(
        await screen.findByRole('button', { name: 'Activar la cuenta de Alan Turing Mathison' }),
      ).toBeInTheDocument()
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: 'Desactivar la cuenta de Ada Lovelace Byron' }),
        ).not.toBeInTheDocument(),
      )
    })
  })

  describe('páginas y filtros', () => {
    it('pide la página siguiente al servidor y muestra el rango', async () => {
      vi.mocked(listarCuentas).mockImplementation(({ pagina }) =>
        Promise.resolve(
          pagina === 1 ? paginaDe([CUENTA_ACTIVA], 1, 25) : paginaDe([CUENTA_DESACTIVADA], 2, 25),
        ),
      )
      const usuario = userEvent.setup()
      renderPantalla()

      const paginas = await screen.findByRole('navigation', { name: 'Páginas de cuentas' })
      expect(within(paginas).getByText('1–20 de 25')).toBeInTheDocument()
      await usuario.click(within(paginas).getByRole('button', { name: 'Siguiente' }))

      expect(await screen.findByRole('link', { name: 'Alan Turing Mathison' })).toBeInTheDocument()
      expect(listarCuentas).toHaveBeenLastCalledWith({
        pagina: 2,
        texto: undefined,
        estado: undefined,
      })
    })

    it('busca en el servidor cuando termina de escribir y vuelve a la primera página', async () => {
      vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.type(await screen.findByLabelText('Buscar cuentas'), 'turing')

      await waitFor(() =>
        expect(listarCuentas).toHaveBeenLastCalledWith({
          pagina: 1,
          texto: 'turing',
          estado: undefined,
        }),
      )
    })

    it('al volver con Atrás, el campo muestra la búsqueda de la URL restaurada', async () => {
      vi.mocked(listarCuentas).mockImplementation(({ pagina }) =>
        Promise.resolve(paginaDe([CUENTA_ACTIVA], pagina, 25)),
      )
      function Atras() {
        const navigate = useNavigate()
        return (
          <button type="button" onClick={() => navigate(-1)}>
            Atrás
          </button>
        )
      }
      const usuario = userEvent.setup()
      render(
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <MemoryRouter>
            <PantallaCuentas />
            <Atras />
          </MemoryRouter>
        </QueryClientProvider>,
      )

      // Busca «ana», pasa a la página 2 y luego busca «beto».
      const campo = await screen.findByLabelText('Buscar cuentas')
      await usuario.type(campo, 'ana')
      await waitFor(() =>
        expect(listarCuentas).toHaveBeenLastCalledWith(expect.objectContaining({ texto: 'ana' })),
      )
      const paginas = await screen.findByRole('navigation', { name: 'Páginas de cuentas' })
      await usuario.click(within(paginas).getByRole('button', { name: 'Siguiente' }))
      await usuario.clear(campo)
      await usuario.type(campo, 'beto')
      await waitFor(() =>
        expect(listarCuentas).toHaveBeenLastCalledWith(expect.objectContaining({ texto: 'beto' })),
      )

      await usuario.click(screen.getByRole('button', { name: 'Atrás' }))

      await waitFor(() => expect(campo).toHaveValue('ana'))
      expect(listarCuentas).toHaveBeenLastCalledWith(
        expect.objectContaining({ texto: 'ana', pagina: 1 }),
      )
      // Pasada la espera del debounce, la búsqueda vieja no vuelve a la URL.
      await new Promise((r) => setTimeout(r, 400))
      expect(campo).toHaveValue('ana')
      expect(listarCuentas).toHaveBeenLastCalledWith(expect.objectContaining({ texto: 'ana' }))
    })

    it('filtra por estado y, sin resultados, ofrece quitar los filtros', async () => {
      vi.mocked(listarCuentas).mockImplementation(({ estado }) =>
        Promise.resolve(estado ? paginaDe([]) : paginaDe([CUENTA_ACTIVA])),
      )
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.selectOptions(await screen.findByLabelText('Estado'), 'desactivada')

      expect(
        await screen.findByText('No encontramos cuentas con esos criterios.'),
      ).toBeInTheDocument()
      expect(listarCuentas).toHaveBeenLastCalledWith({
        pagina: 1,
        texto: undefined,
        estado: 'desactivada',
      })
      await usuario.click(screen.getByRole('button', { name: 'Quitar filtros' }))
      expect(await screen.findByRole('link', { name: 'Ada Lovelace Byron' })).toBeInTheDocument()
    })

    it('las solicitudes de cambio de nombre muestran el total y se paginan', async () => {
      vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
      vi.mocked(listarSolicitudesNombre).mockResolvedValue({
        solicitudes: [SOLICITUD],
        paginacion: { pagina: 1, porPagina: 5, total: 7, totalPaginas: 2 },
      })
      renderPantalla()

      expect(
        await screen.findByRole('heading', { name: 'Solicitudes de cambio de nombre (7)' }),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('navigation', { name: 'Páginas de solicitudes de cambio de nombre' }),
      ).toHaveTextContent('1–5 de 7')
    })
  })
  it('si otro administrador aprueba una solicitud de otra página, relee las cuentas', async () => {
    vi.mocked(listarCuentas).mockResolvedValue(paginaDe([CUENTA_ACTIVA]))
    const pagina = (total: number) => ({
      solicitudes: [SOLICITUD],
      paginacion: { pagina: 1, porPagina: 5, total, totalPaginas: Math.ceil(total / 5) },
    })
    // Las cinco filas de la primera página no cambian; solo baja el total.
    vi.mocked(listarSolicitudesNombre).mockResolvedValueOnce(pagina(7)).mockResolvedValue(pagina(6))
    renderPantalla()

    await screen.findByRole('heading', { name: 'Solicitudes de cambio de nombre (7)' })
    const llamadas = vi.mocked(listarCuentas).mock.calls.length
    // El sondeo relee cada 2 s.
    await screen.findByRole(
      'heading',
      { name: 'Solicitudes de cambio de nombre (6)' },
      { timeout: 4000 },
    )
    await waitFor(() =>
      expect(vi.mocked(listarCuentas).mock.calls.length).toBeGreaterThan(llamadas),
    )
  }, 10_000)
})
