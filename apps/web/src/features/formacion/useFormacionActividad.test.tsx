import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { obtenerSesionActual } from '../cuentas/api'
import { asignarCursoActividad, type FormacionDeActividad } from './formacion.api'
import { claveFormacionActividad, useAsignarCurso } from './useFormacionActividad'

vi.mock('../cuentas/api', async () => {
  const real = await vi.importActual<typeof import('../cuentas/api')>('../cuentas/api')
  return { ...real, obtenerSesionActual: vi.fn() }
})
vi.mock('./formacion.api', async () => {
  const real = await vi.importActual<typeof import('./formacion.api')>('./formacion.api')
  return { ...real, asignarCursoActividad: vi.fn() }
})

function cuenta(idUsuario: string, nombre: string) {
  return {
    idUsuario,
    nombre,
    apellidoPaterno: 'Prueba',
    apellidoMaterno: 'Prueba',
    correo: `${idUsuario}@example.com`,
    tipoCuenta: 'usuario' as const,
    fotoUrl: null,
  }
}

const OLGA = cuenta('olga', 'Olga')
const BETO = cuenta('beto', 'Beto')

const FORMACION: FormacionDeActividad = {
  vista: 'organiza',
  puedeConfigurar: true,
  asignaciones: [],
  participantes: [{ idMembresia: 'm1', nombre: 'Ana López' }],
}

describe('formación de una actividad: respuestas tardías', () => {
  it('una respuesta que llega después de que entró otra cuenta no queda en la suya', async () => {
    vi.mocked(obtenerSesionActual).mockResolvedValue(OLGA)
    let responder!: (f: FormacionDeActividad) => void
    vi.mocked(asignarCursoActividad).mockReturnValue(new Promise((r) => (responder = r)))
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    const envoltura = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useAsignarCurso('act-1'), { wrapper: envoltura })
    await waitFor(() => expect(queryClient.getQueryData(['sesion'])).toEqual(OLGA))

    // Olga asigna; antes de que responda el servidor, sale y entra Beto.
    act(() => result.current.mutate({ idCurso: 'c1', requerido: true, idMembresia: null }))
    act(() => queryClient.setQueryData(['sesion'], BETO))
    await act(async () => responder(FORMACION))

    await waitFor(() =>
      expect(queryClient.getQueryData(claveFormacionActividad('olga', 'act-1'))).toEqual(FORMACION),
    )
    expect(queryClient.getQueryData(claveFormacionActividad('beto', 'act-1'))).toBeUndefined()
  })
})
