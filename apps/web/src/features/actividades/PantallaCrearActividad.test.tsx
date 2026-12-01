import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Usuario } from '../cuentas/api'
import { crearActividad } from './actividades.api'
import { PantallaCrearActividad } from './PantallaCrearActividad'
import type { Actividad } from './tipos'

vi.mock('../cuentas/api', async () => {
  const real = await vi.importActual<typeof import('../cuentas/api')>('../cuentas/api')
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
    obtenerSesionActual: vi.fn().mockResolvedValue(usuario),
    cerrarSesion: vi.fn().mockResolvedValue(undefined),
  }
})

// El backend real cubre crear actividades en este incremento
// (docs/diseno-desarrollo-nucleo.md §11.2, "Actividades I"); se mockea el
// módulo en vez de golpear fetch, mismo patrón que
// apps/web/src/features/cuentas/PantallaIngresar.test.tsx.
vi.mock('./actividades.api', async () => {
  const real = await vi.importActual<typeof import('./actividades.api')>('./actividades.api')
  return { ...real, crearActividad: vi.fn() }
})

const navigateMock = vi.fn()
vi.mock('react-router-dom', async () => {
  const real = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return { ...real, useNavigate: () => navigateMock }
})

function renderPantalla() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PantallaCrearActividad />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

// Solo la descripción (propuesta del 21 nov): las fechas, los días para
// reconocer y los equipos esperados nacen con valores por defecto y se
// ajustan en Planeación.
const CAMPOS_OBLIGATORIOS = ['Nombre de la actividad', 'Objetivo', 'Información general']

async function llenarFormularioValido() {
  await userEvent.type(screen.getByLabelText('Nombre de la actividad'), 'Club de robótica')
  await userEvent.type(screen.getByLabelText('Objetivo'), 'Construir un brazo robótico.')
  await userEvent.type(
    screen.getByLabelText('Información general'),
    'Prototipo funcional con reporte técnico.',
  )
}

describe('PantallaCrearActividad', () => {
  beforeEach(() => {
    vi.mocked(crearActividad).mockReset()
    navigateMock.mockReset()
  })

  it('pide solo la descripción: nombre, objetivo e información general', () => {
    renderPantalla()

    for (const etiqueta of CAMPOS_OBLIGATORIOS) {
      expect(screen.getByLabelText(etiqueta)).toBeRequired()
    }
    expect(screen.queryByLabelText('Fecha de inicio')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Equipos esperados')).not.toBeInTheDocument()
    expect(
      screen.getByText('Las fechas se proponen solas y las ajustas en Planeación.'),
    ).toBeInTheDocument()
  })

  it('ofrece los tres checkboxes de autopercepción, sin marcar por defecto', () => {
    renderPantalla()

    for (const etiqueta of ['Dirigida', 'Semi-dirigida', 'Autodirigida']) {
      expect(screen.getByRole('checkbox', { name: etiqueta })).not.toBeChecked()
    }
  })

  it('bloquea el envío y marca todos los campos obligatorios si están vacíos', async () => {
    renderPantalla()

    await userEvent.click(screen.getByRole('button', { name: 'Crear actividad' }))

    expect(await screen.findAllByText('Este campo es obligatorio.')).toHaveLength(
      CAMPOS_OBLIGATORIOS.length,
    )
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('permite a lo más una opción de autopercepción a la vez', async () => {
    renderPantalla()

    const dirigida = screen.getByRole('checkbox', { name: 'Dirigida' })
    const autodirigida = screen.getByRole('checkbox', { name: 'Autodirigida' })

    await userEvent.click(dirigida)
    expect(dirigida).toBeChecked()

    await userEvent.click(autodirigida)
    expect(autodirigida).toBeChecked()
    expect(dirigida).not.toBeChecked()

    await userEvent.click(autodirigida)
    expect(autodirigida).not.toBeChecked()
  })

  it('crea la actividad y abre su Planeación', async () => {
    const actividadCreada: Actividad = {
      id: 'act-nueva-1',
      nombre: 'Club de robótica',
      objetivo: 'Construir un brazo robótico.',
      fase: 'inscripcion',
      rol: 'organizador',
      numParticipantes: 0,
      fechaClave: 'Clave: ROBOT123',
      claveIngreso: 'ROBOT123',
      nombreOrganizador: 'Ana García López',
    }
    vi.mocked(crearActividad).mockResolvedValueOnce(actividadCreada)

    renderPantalla()

    await llenarFormularioValido()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Autodirigida' }))
    await userEvent.click(screen.getByRole('button', { name: 'Crear actividad' }))

    await waitFor(() =>
      expect(navigateMock).toHaveBeenCalledWith(
        `/actividades/${actividadCreada.id}/creacion/planeacion`,
      ),
    )
    expect(crearActividad).toHaveBeenCalledWith(
      expect.objectContaining({
        nombre: 'Club de robótica',
        tipoActividadPercibida: 'Autodirigida',
      }),
    )
  })
})
