import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { obtenerActividad } from '../actividades/actividades.api'
import type { Actividad } from '../actividades/tipos'
import { obtenerSesionActual } from '../cuentas/api'
import {
  obtenerCurso,
  obtenerFormacionDeActividad,
  obtenerLeccion,
  obtenerMiProgreso,
  obtenerMisConstancias,
  type CursoPublico,
  type LeccionPublica,
  type MiProgresoCurso,
} from './formacion.api'
import { PantallaCurso } from './PantallaCurso'
import { PantallaLeccion } from './PantallaLeccion'

// El curso abierto desde la formación de una actividad (INT-01): el regreso
// es a ella y la actividad viaja de lección en lección.
vi.mock('../cuentas/api', async () => {
  const real = await vi.importActual<typeof import('../cuentas/api')>('../cuentas/api')
  return { ...real, obtenerSesionActual: vi.fn() }
})
vi.mock('../actividades/actividades.api', async () => {
  const real = await vi.importActual<typeof import('../actividades/actividades.api')>(
    '../actividades/actividades.api',
  )
  return { ...real, obtenerActividad: vi.fn() }
})
vi.mock('./formacion.api', async () => {
  const real = await vi.importActual<typeof import('./formacion.api')>('./formacion.api')
  return {
    ...real,
    obtenerCurso: vi.fn(),
    obtenerLeccion: vi.fn(),
    obtenerMiProgreso: vi.fn(),
    obtenerMisConstancias: vi.fn(),
    obtenerFormacionDeActividad: vi.fn(),
  }
})

const ID_ACTIVIDAD = '8f9d75ba-e791-4577-855d-d816cdab3234'

const BETO = {
  idUsuario: 'u2',
  nombre: 'Beto',
  apellidoPaterno: 'Vega',
  apellidoMaterno: 'Seed',
  correo: 'beto@example.com',
  tipoCuenta: 'usuario' as const,
  fotoUrl: null,
}

const LECCIONES: CursoPublico['lecciones'] = [
  {
    idLeccion: 'l1',
    orden: 0,
    titulo: 'Lee el caso',
    tipo: 'lectura',
    obligatoria: true,
    duracionMin: 5,
    disponible: true,
    tipoRecurso: null,
  },
  {
    idLeccion: 'l2',
    orden: 1,
    titulo: 'Redacta tu acuerdo',
    tipo: 'practica',
    obligatoria: true,
    duracionMin: 10,
    disponible: true,
    tipoRecurso: null,
  },
]

const CURSO: CursoPublico = {
  idCurso: 'c1',
  titulo: 'Acuerdos claros',
  resumen: 'Compromisos concretos.',
  objetivo: 'Redactar un acuerdo.',
  practicaFinal: 'Un acuerdo.',
  area: 'organizacion',
  nivel: 'inicial',
  elementos: [],
  numLecciones: 2,
  duracionMin: 15,
  autor: null,
  fechaActualizacion: '2026-09-01T12:00:00.000Z',
  lecciones: LECCIONES,
}

const LECCION: LeccionPublica = {
  ...LECCIONES[0],
  contenido: 'Lee esto primero',
  cuestionario: null,
  recurso: null,
  anterior: null,
  siguiente: { idLeccion: 'l2', titulo: 'Redacta tu acuerdo' },
}

const PROGRESO: MiProgresoCurso = {
  idCurso: 'c1',
  inscrito: true,
  fechaInicio: '2026-11-01T12:00:00.000Z',
  fechaFinalizacion: null,
  leccionesCompletadas: [],
  total: 2,
  completadas: 0,
  porcentaje: 0,
  siguiente: { idLeccion: 'l1', titulo: 'Lee el caso' },
  reflexiones: [],
  autoevaluaciones: [],
}

function renderEn(ruta: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route path="/cursos/:id" element={<PantallaCurso />} />
          <Route path="/cursos/:id/lecciones/:idLeccion" element={<PantallaLeccion />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeAll(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(obtenerSesionActual).mockResolvedValue(BETO)
  vi.mocked(obtenerCurso).mockResolvedValue(CURSO)
  vi.mocked(obtenerLeccion).mockResolvedValue(LECCION)
  vi.mocked(obtenerMiProgreso).mockResolvedValue(PROGRESO)
  vi.mocked(obtenerMisConstancias).mockResolvedValue({ constancias: [], publicas: false })
  vi.mocked(obtenerActividad).mockResolvedValue({
    id: ID_ACTIVIDAD,
    nombre: 'Taller de ecología',
  } as Actividad)
  vi.mocked(obtenerFormacionDeActividad).mockResolvedValue({
    vista: 'participa',
    puedeConfigurar: false,
    asignaciones: [
      {
        idAsignacion: 'as1',
        requerido: true,
        fechaAsignacion: '2026-12-01T12:00:00.000Z',
        destinatario: null,
        curso: {
          idCurso: 'c1',
          titulo: 'Acuerdos claros',
          resumen: '',
          duracionMin: 15,
          numLecciones: 2,
          disponible: true,
        },
        miEstado: 'en_curso',
      },
    ],
  })
})

describe('curso abierto desde una actividad', () => {
  it('la ficha regresa a la formación de la actividad y dice que ahí es requerido', async () => {
    renderEn(`/cursos/c1?actividad=${ID_ACTIVIDAD}`)

    const regreso = await screen.findByRole('link', { name: '← Formación de «Taller de ecología»' })
    expect(regreso).toHaveAttribute('href', `/actividades/${ID_ACTIVIDAD}/formacion`)
    expect(screen.getByText('Requerido en esta actividad')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '← Todos los recursos' })).not.toBeInTheDocument()
    // Las lecciones conservan la actividad de origen.
    expect(screen.getByRole('link', { name: 'Redacta tu acuerdo' })).toHaveAttribute(
      'href',
      `/cursos/c1/lecciones/l2?actividad=${ID_ACTIVIDAD}`,
    )
  })

  it('en una lección, los enlaces al curso y entre lecciones la conservan', async () => {
    renderEn(`/cursos/c1/lecciones/l1?actividad=${ID_ACTIVIDAD}`)

    expect(await screen.findByRole('link', { name: '← Acuerdos claros' })).toHaveAttribute(
      'href',
      `/cursos/c1?actividad=${ID_ACTIVIDAD}`,
    )
    const navegacion = screen.getByRole('navigation', { name: 'Navegación entre lecciones' })
    expect(within(navegacion).getByRole('link', { name: /Siguiente/ })).toHaveAttribute(
      'href',
      `/cursos/c1/lecciones/l2?actividad=${ID_ACTIVIDAD}`,
    )
  })

  it('sin actividad de origen, la ficha regresa a Recursos como siempre', async () => {
    renderEn('/cursos/c1')

    expect(await screen.findByRole('link', { name: '← Todos los recursos' })).toBeInTheDocument()
    expect(obtenerActividad).not.toHaveBeenCalled()
  })

  it('con una actividad de la que no es miembro, también regresa a Recursos', async () => {
    vi.mocked(obtenerActividad).mockRejectedValue(new Error('No encontrada'))
    renderEn(`/cursos/c1?actividad=${ID_ACTIVIDAD}`)

    expect(await screen.findByRole('link', { name: '← Todos los recursos' })).toBeInTheDocument()
  })
})
