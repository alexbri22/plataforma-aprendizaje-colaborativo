import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConProveedores } from '../../pruebas/conProveedores'
import type { Usuario } from '../cuentas'
import { marcarPistaVista, obtenerPistasVistas } from './ayuda.api'
import { GuiaInicio } from './GuiaInicio'
import { reiniciarGuiaDeSesion } from './useGuiaInicio'
import { BotonAyuda } from './BotonAyuda'

// Mismo mock que AppShell.test.tsx: usePistas solo consulta con sesión.
vi.mock('../cuentas/useSesion', async () => {
  const real = await vi.importActual<typeof import('../cuentas/useSesion')>('../cuentas/useSesion')
  const usuario: Usuario = {
    idUsuario: 'u1',
    nombre: 'Ana',
    apellidoPaterno: 'García',
    apellidoMaterno: 'López',
    correo: 'ana@example.com',
    tipoCuenta: 'usuario',
    fotoUrl: null,
  }
  return { ...real, useSesion: () => ({ usuario, cargando: false }) }
})

describe('BotonAyuda', () => {
  beforeEach(() => {
    vi.mocked(marcarPistaVista).mockClear()
  })

  it('la primera vez se abre sola y "Entendido" la marca como vista', async () => {
    vi.mocked(obtenerPistasVistas).mockResolvedValueOnce(['guia-inicio'])
    const usuario = userEvent.setup()
    renderConProveedores(<BotonAyuda idPista="equipos" organiza enPausa={false} />)

    expect(await screen.findByRole('dialog', { name: 'Equipos' })).toHaveTextContent(
      /espacio de cada equipo/,
    )
    await usuario.click(screen.getByRole('button', { name: 'Entendido' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(vi.mocked(marcarPistaVista).mock.calls[0][0]).toBe('equipos')
  })

  it('ya vista, solo se abre al hacer clic, con el texto de quien participa', async () => {
    vi.mocked(obtenerPistasVistas).mockResolvedValueOnce(['guia-inicio', 'equipos'])
    const usuario = userEvent.setup()
    renderConProveedores(<BotonAyuda idPista="equipos" organiza={false} enPausa={false} />)

    await waitFor(() => expect(obtenerPistasVistas).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Ayuda: Equipos' }))
    expect(screen.getByRole('dialog', { name: 'Equipos' })).toHaveTextContent(/entras al tuyo/)
    expect(marcarPistaVista).not.toHaveBeenCalled()
  })

  it('no se abre sola mientras la guía de inicio está abierta', async () => {
    vi.mocked(obtenerPistasVistas).mockResolvedValueOnce([])
    renderConProveedores(<BotonAyuda idPista="equipos" organiza enPausa />)

    await waitFor(() => expect(obtenerPistasVistas).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('GuiaInicio', () => {
  beforeEach(() => {
    vi.mocked(marcarPistaVista).mockClear()
    reiniciarGuiaDeSesion()
  })

  function montar() {
    return renderConProveedores(
      <Routes>
        <Route path="/" element={<GuiaInicio />} />
        <Route path="/actividades/nueva" element={<p>Pantalla de crear</p>} />
      </Routes>,
    )
  }

  it('tiene tres pasos: el texto de bienvenida, qué quieres hacer hoy y dónde está la ayuda', async () => {
    vi.mocked(obtenerPistasVistas).mockResolvedValueOnce([])
    const usuario = userEvent.setup()
    montar()

    expect(await screen.findByRole('dialog', { name: 'Bienvenido a Co3' })).toHaveTextContent(
      /El trabajo en Co3 gira alrededor de las actividades colaborativas/,
    )
    await usuario.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('dialog', { name: '¿Qué quieres hacer hoy?' })).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Decido después' }))
    expect(screen.getByRole('dialog', { name: 'Si tienes dudas' })).toHaveTextContent(
      /en la Descripción de cada actividad/,
    )
  })

  it('elegir crear pasa al último paso y lleva ahí al terminar', async () => {
    vi.mocked(obtenerPistasVistas).mockResolvedValueOnce([])
    const usuario = userEvent.setup()
    montar()

    await usuario.click(await screen.findByRole('button', { name: 'Siguiente' }))
    await usuario.click(screen.getByRole('button', { name: /Crear una actividad/ }))

    expect(screen.getByText('Paso 3 de 3')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Crear mi actividad' }))

    expect(await screen.findByText('Pantalla de crear')).toBeInTheDocument()
    // Sin "No volver a mostrar", solo se cierra por esta sesión.
    expect(marcarPistaVista).not.toHaveBeenCalled()
  })

  it('"Saltar" la cierra por esta sesión; "No volver a mostrar" la marca en el servidor', async () => {
    vi.mocked(obtenerPistasVistas).mockResolvedValue([])
    const usuario = userEvent.setup()
    const { unmount } = montar()

    await usuario.click(await screen.findByRole('button', { name: 'Saltar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(marcarPistaVista).not.toHaveBeenCalled()
    unmount()

    // En la siguiente sesión vuelve a salir.
    reiniciarGuiaDeSesion()
    montar()
    await usuario.click(await screen.findByRole('checkbox', { name: 'No volver a mostrar' }))
    await usuario.click(screen.getByRole('button', { name: 'Saltar' }))
    await waitFor(() =>
      expect(vi.mocked(marcarPistaVista).mock.calls.at(-1)?.[0]).toBe('guia-inicio'),
    )
  })

  it('no aparece si se marcó "No volver a mostrar"', async () => {
    vi.mocked(obtenerPistasVistas).mockResolvedValueOnce(['guia-inicio'])
    montar()

    await waitFor(() => expect(obtenerPistasVistas).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
