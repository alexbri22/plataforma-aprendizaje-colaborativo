import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { obtenerSesionActual } from '../cuentas/api'
import {
  obtenerCurso,
  obtenerLeccion,
  obtenerMiProgreso,
  responderAutoevaluacion,
  type CursoPublico,
  type LeccionPublica,
  type MiProgresoCurso,
  type ResultadoAutoevaluacion,
} from './formacion.api'
import { PantallaLeccion } from './PantallaLeccion'

// Responder una autoevaluación en el visor (incremento 7).
vi.mock('../cuentas/api', async () => {
  const real = await vi.importActual<typeof import('../cuentas/api')>('../cuentas/api')
  return { ...real, obtenerSesionActual: vi.fn() }
})

vi.mock('./formacion.api', async () => {
  const real = await vi.importActual<typeof import('./formacion.api')>('./formacion.api')
  return {
    ...real,
    obtenerCurso: vi.fn(),
    obtenerLeccion: vi.fn(),
    obtenerMiProgreso: vi.fn(),
    responderAutoevaluacion: vi.fn(),
  }
})

const ANA = {
  idUsuario: 'u1',
  nombre: 'Ana',
  apellidoPaterno: 'García',
  apellidoMaterno: 'López',
  correo: 'ana@example.com',
  tipoCuenta: 'usuario' as const,
  fotoUrl: null,
}

const INDICE: CursoPublico['lecciones'][number] = {
  idLeccion: 'l1',
  orden: 0,
  titulo: 'Comprueba lo aprendido',
  tipo: 'autoevaluacion',
  obligatoria: true,
  duracionMin: 5,
  disponible: true,
  tipoRecurso: null,
}

const CURSO: CursoPublico = {
  idCurso: 'c1',
  titulo: 'Acuerdos claros',
  resumen: '',
  objetivo: '',
  practicaFinal: '',
  area: 'organizacion',
  nivel: 'inicial',
  elementos: [],
  numLecciones: 1,
  duracionMin: 5,
  autor: null,
  fechaActualizacion: '2026-09-01T12:00:00.000Z',
  lecciones: [INDICE],
}

const LECCION: LeccionPublica = {
  ...INDICE,
  contenido: 'Responde con calma.',
  cuestionario: {
    minimoAprobatorio: 70,
    preguntas: [
      {
        enunciado: '¿Qué hace observable un compromiso?',
        opciones: [{ texto: 'Que todos estén de acuerdo' }, { texto: 'Quién, qué y para cuándo' }],
      },
      {
        enunciado: '¿Dónde se anota un acuerdo?',
        opciones: [{ texto: 'En un lugar que todos vean' }, { texto: 'En la memoria' }],
      },
    ],
  },
  recurso: null,
  anterior: null,
  siguiente: null,
}

function progreso(parcial: Partial<MiProgresoCurso> = {}): MiProgresoCurso {
  return {
    idCurso: 'c1',
    inscrito: true,
    fechaInicio: '2026-11-01T12:00:00.000Z',
    fechaFinalizacion: null,
    leccionesCompletadas: [],
    total: 1,
    completadas: 0,
    porcentaje: 0,
    siguiente: { idLeccion: 'l1', titulo: 'Comprueba lo aprendido' },
    reflexiones: [],
    autoevaluaciones: [],
    ...parcial,
  }
}

function resultado(parcial: Partial<ResultadoAutoevaluacion>): ResultadoAutoevaluacion {
  return {
    progreso: progreso(),
    cursoCompletadoAhora: false,
    constanciasNuevas: [],
    aciertos: 1,
    total: 2,
    porcentaje: 50,
    minimoAprobatorio: 70,
    aprobada: false,
    preguntas: [
      { correcta: true, retroalimentacion: 'Exacto.', indiceCorrecto: null },
      { correcta: false, retroalimentacion: 'Se olvida.', indiceCorrecto: null },
    ],
    ...parcial,
  }
}

function renderVisor() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/cursos/c1/lecciones/l1']}>
        <Routes>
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
  sessionStorage.clear()
  vi.mocked(obtenerSesionActual).mockResolvedValue(ANA)
  vi.mocked(obtenerCurso).mockResolvedValue(CURSO)
  vi.mocked(obtenerLeccion).mockResolvedValue(LECCION)
  vi.mocked(obtenerMiProgreso).mockResolvedValue(progreso())
})

describe('autoevaluación en el visor', () => {
  it('no se marca a mano; se envía cuando todas tienen respuesta', async () => {
    const user = userEvent.setup()
    vi.mocked(responderAutoevaluacion).mockResolvedValue(resultado({}))
    renderVisor()

    const seccion = await screen.findByRole('region', { name: 'Autoevaluación' })
    expect(within(seccion).getByText(/al menos 70 %/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Marcar como completada' })).not.toBeInTheDocument()

    const enviar = await within(seccion).findByRole('button', { name: 'Revisar mis respuestas' })
    expect(enviar).toBeDisabled()
    await user.click(within(seccion).getByLabelText('Quién, qué y para cuándo'))
    expect(enviar).toBeDisabled()
    await user.click(within(seccion).getByLabelText('En la memoria'))
    await user.click(enviar)

    expect(responderAutoevaluacion).toHaveBeenCalledWith('c1', 'l1', [1, 1])
  })

  it('sin aprobar: muestra la retroalimentación, no la respuesta correcta, y deja reintentar', async () => {
    const user = userEvent.setup()
    vi.mocked(responderAutoevaluacion).mockResolvedValue(resultado({}))
    renderVisor()

    const seccion = await screen.findByRole('region', { name: 'Autoevaluación' })
    await user.click(within(seccion).getByLabelText('Quién, qué y para cuándo'))
    await user.click(within(seccion).getByLabelText('En la memoria'))
    await user.click(within(seccion).getByRole('button', { name: 'Revisar mis respuestas' }))

    expect(await within(seccion).findByText(/Obtuviste 50 %/)).toBeInTheDocument()
    expect(within(seccion).getByText('Exacto.')).toBeInTheDocument()
    expect(within(seccion).getByText('Se olvida.')).toBeInTheDocument()
    expect(within(seccion).queryByText('Respuesta correcta')).not.toBeInTheDocument()
    // Mientras se ve el resultado, las respuestas no se cambian.
    expect(within(seccion).getByLabelText('En la memoria')).toBeDisabled()

    await user.click(within(seccion).getByRole('button', { name: 'Intentar de nuevo' }))
    expect(within(seccion).getByLabelText('En la memoria')).not.toBeChecked()
    expect(within(seccion).getByRole('button', { name: 'Revisar mis respuestas' })).toBeDisabled()
  })

  it('al aprobar señala las correctas y, si era lo último, avisa que terminó el curso', async () => {
    const user = userEvent.setup()
    vi.mocked(responderAutoevaluacion).mockResolvedValue(
      resultado({
        aciertos: 2,
        porcentaje: 100,
        aprobada: true,
        cursoCompletadoAhora: true,
        constanciasNuevas: [
          {
            folio: 'CO3-7KQM-4XPA',
            tipo: 'curso',
            titulo: 'Acuerdos claros',
            numCursos: 0,
            fechaFinalizacion: '2026-11-25T12:00:00.000Z',
          },
        ],
        preguntas: [
          { correcta: true, retroalimentacion: 'Exacto.', indiceCorrecto: 1 },
          { correcta: true, retroalimentacion: 'Sí.', indiceCorrecto: 0 },
        ],
      }),
    )
    renderVisor()

    const seccion = await screen.findByRole('region', { name: 'Autoevaluación' })
    await user.click(within(seccion).getByLabelText('Quién, qué y para cuándo'))
    await user.click(within(seccion).getByLabelText('En un lugar que todos vean'))
    await user.click(within(seccion).getByRole('button', { name: 'Revisar mis respuestas' }))

    expect(await within(seccion).findByText(/Aprobaste: 2 de 2/)).toBeInTheDocument()
    expect(within(seccion).getAllByText('Respuesta correcta')).toHaveLength(2)
    expect(await screen.findByText('Completaste el curso')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver tu constancia' })).toHaveAttribute(
      'href',
      '/constancias/CO3-7KQM-4XPA',
    )
  })

  it('dice si ya la aprobaste antes', async () => {
    vi.mocked(obtenerMiProgreso).mockResolvedValue(
      progreso({
        autoevaluaciones: [{ idLeccion: 'l1', intentos: 3, mejorPorcentaje: 100, aprobada: true }],
      }),
    )
    renderVisor()

    expect(
      await screen.findByText(/Ya aprobaste esta autoevaluación \(mejor resultado: 100 %\)/),
    ).toBeInTheDocument()
  })

  it('sin sesión se ven las preguntas, pero hay que entrar para responder', async () => {
    vi.mocked(obtenerSesionActual).mockResolvedValue(null)
    renderVisor()

    const seccion = await screen.findByRole('region', { name: 'Autoevaluación' })
    expect(within(seccion).getByLabelText('En la memoria')).toBeDisabled()
    expect(within(seccion).getByRole('link', { name: 'Ingresa' })).toHaveAttribute(
      'href',
      '/ingresar',
    )
    expect(within(seccion).queryByRole('button', { name: 'Revisar mis respuestas' })).toBeNull()
    expect(obtenerMiProgreso).not.toHaveBeenCalled()
  })

  it('con sesión se puede responder aunque falle la consulta del progreso', async () => {
    const user = userEvent.setup()
    vi.mocked(obtenerMiProgreso).mockRejectedValue(new Error('sin conexión'))
    vi.mocked(responderAutoevaluacion).mockResolvedValue(resultado({}))
    renderVisor()

    const seccion = await screen.findByRole('region', { name: 'Autoevaluación' })
    const opcion = await within(seccion).findByLabelText('Quién, qué y para cuándo')
    await vi.waitFor(() => expect(opcion).toBeEnabled())
    expect(within(seccion).queryByText(/crea una cuenta/)).not.toBeInTheDocument()
    await user.click(opcion)
    await user.click(within(seccion).getByLabelText('En la memoria'))
    await user.click(within(seccion).getByRole('button', { name: 'Revisar mis respuestas' }))
    expect(responderAutoevaluacion).toHaveBeenCalledWith('c1', 'l1', [1, 1])
  })

  it('si cambian las preguntas, las respuestas empiezan en blanco', async () => {
    const user = userEvent.setup()
    vi.mocked(responderAutoevaluacion).mockResolvedValue(resultado({}))
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/cursos/c1/lecciones/l1']}>
          <Routes>
            <Route path="/cursos/:id/lecciones/:idLeccion" element={<PantallaLeccion />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const seccion = await screen.findByRole('region', { name: 'Autoevaluación' })
    await user.click(await within(seccion).findByLabelText('Quién, qué y para cuándo'))
    await user.click(within(seccion).getByLabelText('En la memoria'))

    // El curso se actualizó con una tercera pregunta y la lección se relee.
    const conTres = {
      ...LECCION,
      cuestionario: {
        ...LECCION.cuestionario!,
        preguntas: [
          ...LECCION.cuestionario!.preguntas,
          {
            enunciado: '¿Quién revisa el acuerdo?',
            opciones: [{ texto: 'Todo el equipo' }, { texto: 'Nadie' }],
          },
        ],
      },
    }
    vi.mocked(obtenerLeccion).mockResolvedValue(conTres)
    await act(() => queryClient.invalidateQueries())

    // El formulario se montó de nuevo: se busca la sección otra vez.
    await screen.findByLabelText('Todo el equipo')
    const nueva = screen.getByRole('region', { name: 'Autoevaluación' })
    expect(within(nueva).getByLabelText('En la memoria')).not.toBeChecked()
    await user.click(within(nueva).getByLabelText('Quién, qué y para cuándo'))
    await user.click(within(nueva).getByLabelText('En la memoria'))
    await user.click(within(nueva).getByLabelText('Todo el equipo'))
    await user.click(within(nueva).getByRole('button', { name: 'Revisar mis respuestas' }))
    expect(responderAutoevaluacion).toHaveBeenCalledWith('c1', 'l1', [1, 1, 0])
  })
})
