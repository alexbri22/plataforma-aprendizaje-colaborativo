import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { obtenerSesionActual } from '../cuentas/api'
import { AvisoFormacionActividad } from './AvisoFormacionActividad'
import {
  obtenerFormacionDeActividad,
  type CursoAsignado,
  type FormacionDeActividad,
} from './formacion.api'

vi.mock('../cuentas/api', async () => {
  const real = await vi.importActual<typeof import('../cuentas/api')>('../cuentas/api')
  return { ...real, obtenerSesionActual: vi.fn() }
})
vi.mock('./formacion.api', async () => {
  const real = await vi.importActual<typeof import('./formacion.api')>('./formacion.api')
  return { ...real, obtenerFormacionDeActividad: vi.fn() }
})

const DANA = {
  idUsuario: 'u1',
  nombre: 'Dana',
  apellidoPaterno: 'Prueba',
  apellidoMaterno: 'Nueva',
  correo: 'dana@example.com',
  tipoCuenta: 'usuario' as const,
  fotoUrl: null,
}

function asignacion(parcial: Partial<CursoAsignado>): CursoAsignado {
  return {
    idAsignacion: 'as1',
    requerido: true,
    fechaAsignacion: '2026-12-01T12:00:00.000Z',
    destinatario: null,
    curso: {
      idCurso: 'c1',
      titulo: 'Acuerdos claros',
      resumen: '',
      duracionMin: 30,
      numLecciones: 3,
      disponible: true,
    },
    miEstado: 'sin_empezar',
    ...parcial,
  }
}

function montar(formacion: FormacionDeActividad) {
  vi.mocked(obtenerFormacionDeActividad).mockResolvedValue(formacion)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AvisoFormacionActividad idActividad="act-1" />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(obtenerSesionActual).mockResolvedValue(DANA)
})

describe('aviso de formación en Descripción', () => {
  it('quien participa ve cuántos cursos requeridos le faltan y a dónde ir', async () => {
    montar({
      vista: 'participa',
      puedeConfigurar: false,
      asignaciones: [
        asignacion({}),
        asignacion({ idAsignacion: 'as2', miEstado: 'terminado' }),
        asignacion({ idAsignacion: 'as3', requerido: false }),
      ],
    })

    expect(await screen.findByText(/te pide/)).toHaveTextContent(
      'Quien organiza te pide 1 curso para esta actividad. No bloquea nada: puedes empezar desde ahora.',
    )
    expect(screen.getByRole('link', { name: /Ver tu formación/ })).toHaveAttribute(
      'href',
      '/actividades/act-1/formacion',
    )
  })

  it('con todo lo requerido terminado no ocupa lugar', async () => {
    const { container } = montar({
      vista: 'participa',
      puedeConfigurar: false,
      asignaciones: [asignacion({ miEstado: 'terminado' })],
    })
    await vi.waitFor(() => expect(obtenerFormacionDeActividad).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(container).toBeEmptyDOMElement()
  })

  it('quien organiza y aún no asigna nada ve que puede hacerlo', async () => {
    montar({ vista: 'organiza', puedeConfigurar: true, asignaciones: [], participantes: [] })

    // Asigna en Planeación, donde vive su Formación.
    expect(await screen.findByRole('link', { name: /Asignar cursos/ })).toHaveAttribute(
      'href',
      '/actividades/act-1/creacion/planeacion#formacion',
    )
  })
})
