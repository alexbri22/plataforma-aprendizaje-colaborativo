import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { renderConProveedores } from '../pruebas/conProveedores'
import { describe, expect, it, vi } from 'vitest'
import type { Usuario } from '../features/cuentas'
import { AppShell, type SeccionApp } from './AppShell'

// Mismo mock que PantallaProximamente.test.tsx, por el mismo import circular.
vi.mock('../features/cuentas/useSesion', async () => {
  const real = await vi.importActual<typeof import('../features/cuentas/useSesion')>(
    '../features/cuentas/useSesion',
  )
  const usuario: Usuario = {
    idUsuario: 'u1',
    nombre: 'Ana',
    apellidoPaterno: 'García',
    apellidoMaterno: 'López',
    correo: 'ana@example.com',
    tipoCuenta: 'usuario',
    fotoUrl: null,
  }
  return {
    ...real,
    useSesion: () => ({ usuario, cargando: false }),
    useCerrarSesionEnServidor: () => ({
      mutate: (_: unknown, opciones?: { onSuccess?: () => void }) => opciones?.onSuccess?.(),
      isPending: false,
      isSuccess: false,
      isError: false,
    }),
    useOlvidarSesion: () => vi.fn(),
  }
})

function montar(seccionActiva: SeccionApp) {
  return renderConProveedores(
    <AppShell seccionActiva={seccionActiva} titulo="Pantalla">
      <p>contenido</p>
    </AppShell>,
  )
}

describe('AppShell', () => {
  it('no ofrece Mi perfil en la navegación principal', () => {
    montar('recursos')

    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(within(nav).queryByRole('link', { name: /perfil/i })).not.toBeInTheDocument()
  })

  it('el nombre de la cuenta lleva al perfil', () => {
    montar('recursos')

    const enlace = screen.getByRole('link', { name: 'Ana García, ver mi perfil' })
    expect(enlace).toHaveAttribute('href', '/perfil')
    expect(enlace).not.toHaveAttribute('aria-current')
  })

  it('en Mi perfil, el nombre se marca como la página actual', () => {
    montar('perfil')

    expect(screen.getByRole('link', { name: 'Ana García, ver mi perfil' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  // En pantallas angostas la barra lateral se abre como panel (useMenuMovil).
  it('el menú móvil se abre, se cierra con Escape y al elegir un destino', async () => {
    const user = userEvent.setup()
    montar('recursos')
    const botonMenu = screen.getByRole('button', { name: 'Menú' })
    expect(botonMenu).toHaveAttribute('aria-expanded', 'false')

    await user.click(botonMenu)
    expect(botonMenu).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Cerrar menú' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(botonMenu).toHaveAttribute('aria-expanded', 'false')
    expect(botonMenu).toHaveFocus()

    await user.click(botonMenu)
    const nav = screen.getByRole('navigation', { name: 'Principal' })
    await user.click(within(nav).getByRole('link', { name: 'Recursos' }))
    expect(botonMenu).toHaveAttribute('aria-expanded', 'false')
  })

  // Pedido del 30 de noviembre: al salir se vuelve a la portada.
  it('cerrar sesión lleva a la portada', async () => {
    const user = userEvent.setup()
    renderConProveedores(
      <Routes>
        <Route
          path="/recursos"
          element={
            <AppShell seccionActiva="recursos" titulo="Pantalla">
              <p>contenido</p>
            </AppShell>
          }
        />
        <Route path="/" element={<p>Portada</p>} />
      </Routes>,
      { ruta: '/recursos' },
    )

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByText('Portada')).toBeInTheDocument()
  })
})
