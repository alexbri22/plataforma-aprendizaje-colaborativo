import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { RutaProtegida } from '../app/RutaProtegida'
import { cerrarSesion, obtenerSesionActual } from '../features/cuentas/api'
import { RutaAdmin } from '../features/administracion/RutaAdmin'
import { AppShell } from './AppShell'

// A diferencia de AppShell.test.tsx, aquí la sesión es la de verdad (solo se
// simula la API): así se ve la carrera entre borrar la sesión y navegar.
vi.mock('../features/cuentas/api', async () => {
  const real =
    await vi.importActual<typeof import('../features/cuentas/api')>('../features/cuentas/api')
  return { ...real, obtenerSesionActual: vi.fn(), cerrarSesion: vi.fn() }
})

const ANA = {
  idUsuario: 'u1',
  nombre: 'Ana',
  apellidoPaterno: 'García',
  apellidoMaterno: 'López',
  correo: 'ana@example.com',
  tipoCuenta: 'administrador' as const,
  fotoUrl: null,
}

function pantalla() {
  return (
    <AppShell seccionActiva="cuentas" titulo="Pantalla">
      <p>contenido</p>
    </AppShell>
  )
}

// Pedido del 30 de noviembre: al salir se vuelve a la portada, también desde
// una pantalla protegida. Antes, la sesión se borraba primero y la guarda de
// la ruta mandaba a /ingresar antes de que llegara la navegación a /.
describe('cerrar sesión desde una pantalla protegida', () => {
  it.each([
    ['RutaProtegida', (hijo: ReactElement) => <RutaProtegida>{hijo}</RutaProtegida>],
    ['RutaAdmin', (hijo: ReactElement) => <RutaAdmin>{hijo}</RutaAdmin>],
  ])('con %s lleva a la portada, no al ingreso', async (_nombre, proteger) => {
    vi.mocked(obtenerSesionActual).mockResolvedValue(ANA)
    vi.mocked(cerrarSesion).mockResolvedValue(undefined)
    const user = userEvent.setup()
    // BrowserRouter, como en la app: navega con una transición de React, y
    // ahí estaba la carrera. MemoryRouter no la reproduce.
    window.history.replaceState(null, '', '/privada')
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
            <Route path="/privada" element={proteger(pantalla())} />
            <Route path="/" element={<p>Portada</p>} />
            <Route path="/ingresar" element={<p>Ingresar</p>} />
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>,
    )

    await user.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))

    expect(await screen.findByText('Portada')).toBeInTheDocument()
    expect(cerrarSesion).toHaveBeenCalled()
    expect(screen.queryByText('Ingresar')).not.toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
  })

  it('si el servidor no confirma el cierre, se queda, lo dice y deja reintentar', async () => {
    vi.mocked(obtenerSesionActual).mockResolvedValue(ANA)
    vi.mocked(cerrarSesion)
      .mockRejectedValueOnce(new Error('sin conexión'))
      .mockResolvedValueOnce(undefined)
    const user = userEvent.setup()
    window.history.replaceState(null, '', '/privada')
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
            <Route path="/privada" element={<RutaProtegida>{pantalla()}</RutaProtegida>} />
            <Route path="/" element={<p>Portada</p>} />
            <Route path="/ingresar" element={<p>Ingresar</p>} />
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>,
    )

    await user.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No pudimos cerrar tu sesión. Intenta de nuevo.',
    )
    expect(window.location.pathname).toBe('/privada')
    // La sesión de este navegador sigue: no se fingió el cierre.
    expect(queryClient.getQueryData(['sesion'])).toEqual(ANA)

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByText('Portada')).toBeInTheDocument()
    expect(queryClient.getQueryData(['sesion'])).toBeNull()
  })
})
