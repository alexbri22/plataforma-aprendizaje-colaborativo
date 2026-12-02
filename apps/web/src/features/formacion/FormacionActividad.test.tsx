import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Usuario } from '../cuentas/api'
import { obtenerActividad } from '../actividades/actividades.api'
import type { Actividad } from '../actividades/tipos'
import {
  asignarCursoActividad,
  cambiarRequeridoActividad,
  listarCursos,
  obtenerFormacionDeActividad,
  quitarAsignacionActividad,
  marcarFormacionVista,
  type CursoAsignado,
  type FormacionDeActividad,
} from './formacion.api'
import {
  PantallaFormacionActividad,
  SeccionFormacionPlaneacion,
} from './PantallaFormacionActividad'

// Formación de una actividad (INT-01, incremento 7 de Formación).
vi.mock('../cuentas/api', async () => {
  const real = await vi.importActual<typeof import('../cuentas/api')>('../cuentas/api')
  const usuario: Usuario = {
    idUsuario: 'u1',
    nombre: 'Olga',
    apellidoPaterno: 'Ruiz',
    apellidoMaterno: 'Paz',
    correo: 'olga@example.com',
    tipoCuenta: 'usuario',
    fotoUrl: null,
  }
  return { ...real, obtenerSesionActual: vi.fn().mockResolvedValue(usuario) }
})

vi.mock('../actividades/actividades.api', async () => {
  const real = await vi.importActual<typeof import('../actividades/actividades.api')>(
    '../actividades/actividades.api',
  )
  return { ...real, obtenerActividad: vi.fn() }
})

// La barra de la actividad también pide el ritual y el historial: sin esto
// saldrían a la red.
vi.mock('../insignias/insignias.api', async () => {
  const real = await vi.importActual<typeof import('../insignias/insignias.api')>(
    '../insignias/insignias.api',
  )
  return { ...real, obtenerRitual: vi.fn().mockResolvedValue(null) }
})

vi.mock('../historial/historial.api', async () => {
  const real = await vi.importActual<typeof import('../historial/historial.api')>(
    '../historial/historial.api',
  )
  return {
    ...real,
    obtenerHistorial: vi.fn().mockResolvedValue({ eventos: [], cursorSiguiente: null }),
  }
})

vi.mock('./formacion.api', async () => {
  const real = await vi.importActual<typeof import('./formacion.api')>('./formacion.api')
  return {
    ...real,
    obtenerFormacionDeActividad: vi.fn(),
    asignarCursoActividad: vi.fn(),
    cambiarRequeridoActividad: vi.fn(),
    quitarAsignacionActividad: vi.fn(),
    marcarFormacionVista: vi.fn(),
    listarCursos: vi.fn(),
  }
})

const ACTIVIDAD: Actividad = {
  id: 'act-1',
  nombre: 'Club de robótica',
  objetivo: 'Construir un brazo robótico.',
  fase: 'desarrollo',
  rol: 'organizador',
  numParticipantes: 2,
  fechaClave: 'Clave: ROBOT2XY',
  nombreOrganizador: 'Olga Ruiz Paz',
  fechaInicio: '2026-09-01',
  fechaTermino: '2026-12-01',
  plazoCierreDias: 10,
  capacidades: ['configurar_formacion'],
}

const CURSO = {
  idCurso: 'c1',
  titulo: 'Acuerdos claros',
  resumen: 'Compromisos concretos.',
  duracionMin: 30,
  numLecciones: 3,
  disponible: true,
}

function asignacion(parcial: Partial<CursoAsignado>): CursoAsignado {
  return {
    idAsignacion: 'as1',
    requerido: true,
    fechaAsignacion: '2026-11-20T12:00:00.000Z',
    destinatario: null,
    curso: CURSO,
    ...parcial,
  }
}

const PARTICIPANTES = [
  { idMembresia: 'm-ana', nombre: 'Ana López' },
  { idMembresia: 'm-beto', nombre: 'Beto Díaz' },
]

const ORGANIZA: FormacionDeActividad = {
  vista: 'organiza',
  puedeConfigurar: true,
  participantes: PARTICIPANTES,
  asignaciones: [
    asignacion({
      avance: [
        {
          idMembresia: 'm-ana',
          nombre: 'Ana López',
          fechaFinalizacion: '2026-11-22T12:00:00.000Z',
        },
        { idMembresia: 'm-beto', nombre: 'Beto Díaz', fechaFinalizacion: null },
      ],
    }),
    asignacion({
      idAsignacion: 'as2',
      requerido: false,
      destinatario: { idMembresia: 'm-beto', nombre: 'Beto Díaz' },
      curso: { ...CURSO, idCurso: 'c2', titulo: 'Retrospectivas' },
      avance: [{ idMembresia: 'm-beto', nombre: 'Beto Díaz', fechaFinalizacion: null }],
    }),
  ],
}

function renderPantalla() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/actividades/act-1/formacion']}>
        <Routes>
          <Route path="/actividades/:id/formacion" element={<PantallaFormacionActividad />} />
          {/* Quien organiza la ve en Planeación (la sección, sin el resto de
              la pantalla). */}
          <Route
            path="/actividades/:id/creacion/planeacion"
            element={<SeccionFormacionPlaneacion idActividad="act-1" />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD)
  vi.mocked(obtenerFormacionDeActividad).mockResolvedValue(ORGANIZA)
})

describe('quien organiza', () => {
  it('la ruta de Formación lo lleva a su sección en Planeación', async () => {
    renderPantalla()
    expect(await screen.findByRole('region', { name: 'Formación' })).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Para todo el grupo' })).toBeInTheDocument()
  })

  it('ve los cursos del grupo y los de una persona, con quién los terminó', async () => {
    const user = userEvent.setup()
    renderPantalla()

    const grupo = await screen.findByRole('region', { name: 'Para todo el grupo' })
    expect(within(grupo).getByText('Requerido')).toBeInTheDocument()
    await user.click(within(grupo).getByText('1 de 2 lo terminaron'))
    expect(within(grupo).getByText('Terminó el 22 de noviembre de 2026')).toBeInTheDocument()
    expect(within(grupo).getByText('Pendiente')).toBeInTheDocument()

    const individuales = screen.getByRole('region', { name: 'Para una persona' })
    expect(within(individuales).getByText('Para Beto Díaz')).toBeInTheDocument()
    expect(within(individuales).getByText('Sugerido')).toBeInTheDocument()
  })

  it('en un grupo grande, la lista de quién terminó va por páginas', async () => {
    const avance = Array.from({ length: 12 }, (_, i) => ({
      idMembresia: `m${i}`,
      nombre: `Persona ${String(i).padStart(2, '0')}`,
      fechaFinalizacion: null,
    }))
    vi.mocked(obtenerFormacionDeActividad).mockResolvedValue({
      ...ORGANIZA,
      asignaciones: [asignacion({ avance })],
    })
    const user = userEvent.setup()
    renderPantalla()

    const grupo = await screen.findByRole('region', { name: 'Para todo el grupo' })
    await user.click(within(grupo).getByText('0 de 12 lo terminaron'))
    expect(within(grupo).getByText('Persona 09')).toBeInTheDocument()
    expect(within(grupo).queryByText('Persona 10')).not.toBeInTheDocument()

    const paginas = within(grupo).getByRole('navigation', {
      name: 'Páginas de quién terminó Acuerdos claros',
    })
    await user.click(within(paginas).getByRole('button', { name: 'Siguiente' }))
    expect(within(grupo).getByText('Persona 11')).toBeInTheDocument()
  })

  it('cambia entre requerido y sugerido, y quita', async () => {
    const user = userEvent.setup()
    vi.mocked(cambiarRequeridoActividad).mockResolvedValue(ORGANIZA)
    vi.mocked(quitarAsignacionActividad).mockResolvedValue({ ...ORGANIZA, asignaciones: [] })
    renderPantalla()

    const grupo = await screen.findByRole('region', { name: 'Para todo el grupo' })
    await user.click(within(grupo).getByRole('button', { name: 'Cambiar a sugerido' }))
    expect(cambiarRequeridoActividad).toHaveBeenCalledWith('act-1', 'as1', false)

    // Quitar pide confirmación: cancelar no borra nada.
    const quitar = screen.getByRole('button', { name: 'Quitar «Retrospectivas» de Beto Díaz' })
    await user.click(quitar)
    const confirmacion = screen.getByRole('dialog', { name: '¿Quitar este curso?' })
    expect(confirmacion).toHaveTextContent(
      '«Retrospectivas» dejará de aparecer para Beto Díaz en esta actividad.',
    )
    await user.click(within(confirmacion).getByRole('button', { name: 'Cancelar' }))
    expect(quitarAsignacionActividad).not.toHaveBeenCalled()

    await user.click(quitar)
    await user.click(screen.getByRole('button', { name: 'Sí, quitar' }))
    expect(quitarAsignacionActividad).toHaveBeenCalledWith('act-1', 'as2')
    expect(await screen.findByText('Todavía no hay cursos para todo el grupo.')).toBeInTheDocument()
  })

  it('si alguien lo terminó antes de asignarlo, lo dice', async () => {
    const user = userEvent.setup()
    vi.mocked(obtenerFormacionDeActividad).mockResolvedValue({
      ...ORGANIZA,
      asignaciones: [
        asignacion({
          avance: [
            {
              idMembresia: 'm-ana',
              nombre: 'Ana López',
              fechaFinalizacion: '2026-11-10T12:00:00.000Z',
            },
          ],
        }),
      ],
    })
    renderPantalla()

    const grupo = await screen.findByRole('region', { name: 'Para todo el grupo' })
    await user.click(within(grupo).getByText('1 de 1 lo terminó'))
    expect(
      within(grupo).getByText('Terminó el 10 de noviembre de 2026 (antes de asignarlo)'),
    ).toBeInTheDocument()
  })

  it('asigna un curso a una sola persona, como sugerido', async () => {
    const user = userEvent.setup()
    vi.mocked(listarCursos).mockResolvedValue({
      cursos: [
        {
          idCurso: 'c1',
          titulo: 'Acuerdos claros',
          resumen: '',
          area: null,
          nivel: null,
          elementos: [],
          numLecciones: 3,
          duracionMin: 30,
          fechaActualizacion: '2026-09-01T00:00:00.000Z',
        },
        {
          idCurso: 'c3',
          titulo: 'Escucha activa',
          resumen: '',
          area: 'comunicacion',
          nivel: 'inicial',
          elementos: [],
          numLecciones: 2,
          duracionMin: 20,
          fechaActualizacion: '2026-09-01T00:00:00.000Z',
        },
      ],
      paginacion: { pagina: 1, porPagina: 6, total: 2, totalPaginas: 1 },
    })
    vi.mocked(asignarCursoActividad).mockResolvedValue(ORGANIZA)
    renderPantalla()

    await user.click(await screen.findByRole('button', { name: 'Asignar un curso' }))
    const dialogo = screen.getByRole('dialog', { name: 'Asignar un curso' })
    // El que ya es del grupo no se puede elegir.
    expect(await within(dialogo).findByRole('radio', { name: /Acuerdos claros/ })).toBeDisabled()
    // Cada opción dice de qué trata y deja revisarla en otra pestaña.
    expect(
      within(dialogo).getByText('Comunicación · Inicial · 2 lecciones · 20 min'),
    ).toBeInTheDocument()
    expect(
      within(dialogo).getByRole('link', { name: 'Ver «Escucha activa» en otra pestaña' }),
    ).toHaveAttribute('target', '_blank')
    await user.click(within(dialogo).getByRole('radio', { name: /Escucha activa/ }))
    await user.selectOptions(within(dialogo).getByLabelText('Para'), 'm-ana')
    await user.selectOptions(within(dialogo).getByLabelText('Cómo'), 'sugerido')
    await user.click(within(dialogo).getByRole('button', { name: 'Asignar curso' }))

    expect(asignarCursoActividad).toHaveBeenCalledWith('act-1', {
      idCurso: 'c3',
      requerido: false,
      idMembresia: 'm-ana',
    })
  })

  it('sin permiso para configurar, solo mira', async () => {
    vi.mocked(obtenerFormacionDeActividad).mockResolvedValue({
      ...ORGANIZA,
      puedeConfigurar: false,
    })
    renderPantalla()

    await screen.findByRole('region', { name: 'Para todo el grupo' })
    expect(screen.queryByRole('button', { name: 'Asignar un curso' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Quitar/ })).not.toBeInTheDocument()
  })
})

describe('quien participa', () => {
  it('ve sus cursos con su estado, los suyos marcados "Para ti", y el aviso de privacidad', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue({
      ...ACTIVIDAD,
      rol: 'participante',
      capacidades: [],
    })
    vi.mocked(obtenerFormacionDeActividad).mockResolvedValue({
      vista: 'participa',
      puedeConfigurar: false,
      asignaciones: [
        asignacion({ miEstado: 'terminado' }),
        asignacion({
          idAsignacion: 'as2',
          requerido: false,
          destinatario: { idMembresia: 'm-ana', nombre: 'Ana López' },
          curso: { ...CURSO, idCurso: 'c2', titulo: 'Retrospectivas' },
          miEstado: 'en_curso',
        }),
      ],
    })
    renderPantalla()

    expect(await screen.findByText(/no tus respuestas ni tus reflexiones/)).toBeInTheDocument()
    const lista = screen.getByRole('list', { name: 'Mis cursos de la actividad' })
    const tarjetas = within(lista).getAllByRole('listitem')
    expect(within(tarjetas[0]).getByText(/Terminado/)).toBeInTheDocument()
    expect(within(tarjetas[1]).getByText('Para ti')).toBeInTheDocument()
    expect(within(tarjetas[1]).getByRole('link', { name: /Continuar/ })).toHaveAttribute(
      'href',
      '/cursos/c2?actividad=act-1',
    )
    expect(screen.queryByRole('button', { name: 'Asignar un curso' })).not.toBeInTheDocument()
  })

  it('al entrar con cursos nuevos los marca como vistos y señala cuál es nuevo', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue({
      ...ACTIVIDAD,
      rol: 'participante',
      capacidades: [],
    })
    vi.mocked(marcarFormacionVista).mockResolvedValue(undefined)
    vi.mocked(obtenerFormacionDeActividad).mockResolvedValue({
      vista: 'participa',
      puedeConfigurar: false,
      sinVer: 1,
      asignaciones: [
        asignacion({ miEstado: 'en_curso', nuevo: false }),
        asignacion({
          idAsignacion: 'as2',
          curso: { ...CURSO, idCurso: 'c2', titulo: 'Retrospectivas' },
          miEstado: 'sin_empezar',
          nuevo: true,
        }),
      ],
    })
    renderPantalla()

    const lista = await screen.findByRole('list', { name: 'Mis cursos de la actividad' })
    const tarjetas = within(lista).getAllByRole('listitem')
    expect(within(tarjetas[1]).getByText('Nuevo')).toBeInTheDocument()
    expect(within(tarjetas[0]).queryByText('Nuevo')).not.toBeInTheDocument()
    await vi.waitFor(() => expect(marcarFormacionVista).toHaveBeenCalledWith('act-1'))
    // La etiqueta se queda durante esta visita.
    expect(within(tarjetas[1]).getByText('Nuevo')).toBeInTheDocument()
  })

  it('sin cursos nuevos no marca nada', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue({
      ...ACTIVIDAD,
      rol: 'participante',
      capacidades: [],
    })
    vi.mocked(obtenerFormacionDeActividad).mockResolvedValue({
      vista: 'participa',
      puedeConfigurar: false,
      sinVer: 0,
      asignaciones: [asignacion({ miEstado: 'en_curso', nuevo: false })],
    })
    renderPantalla()

    await screen.findByRole('list', { name: 'Mis cursos de la actividad' })
    expect(marcarFormacionVista).not.toHaveBeenCalled()
  })
})
