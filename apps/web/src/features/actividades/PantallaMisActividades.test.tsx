import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Usuario } from '../cuentas/api'
import { ACTIVIDADES_PRUEBA } from './actividades.fixtures'
import { PantallaMisActividades } from './PantallaMisActividades'
import type { ConsultaActividades } from './consultas'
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

// El backend real solo cubre crear y listar actividades en este incremento
// (docs/diseno-desarrollo-nucleo.md §11.2, "Actividades I"). Se mockea aquí
// todo el módulo, en vez de golpear fetch, para no depender de un servidor
// en las pruebas de la pantalla (mismo patrón que
// apps/web/src/features/cuentas/PantallaIngresar.test.tsx).
let actividades: Actividad[]

vi.mock('./actividades.api', () => ({
  obtenerActividades: vi.fn(() => Promise.resolve(actividades)),
}))

function renderPantalla(consulta: ConsultaActividades) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PantallaMisActividades consulta={consulta} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const nombres = () =>
  screen.getAllByRole('heading', { level: 3 }).map((titulo) => titulo.textContent)

describe('PantallaMisActividades', () => {
  beforeEach(() => {
    actividades = [...ACTIVIDADES_PRUEBA]
    localStorage.clear()
  })

  it('Actividades muestra todas, de los dos roles, sin las archivadas fuera', async () => {
    renderPantalla('todas')
    await screen.findByText('Proyecto de ecosistemas')
    expect(screen.getByText('Debate de genética')).toBeInTheDocument()
    expect(screen.getByText('Curso de introducción a bases de datos')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Actividades' })).toBeInTheDocument()
  })

  it('Creación, Supervisión y Cierre muestran lo que se organiza o co-organiza en esa etapa', async () => {
    renderPantalla('supervision')
    await screen.findByText('Taller de retroalimentación entre pares')
    expect(nombres()).toEqual([
      'Taller de retroalimentación entre pares',
      'Diplomado en evaluación educativa',
    ])
    expect(screen.getByRole('heading', { level: 1, name: 'Supervisión' })).toBeInTheDocument()
  })

  it('Participación muestra todas en las que participa, en cualquier etapa', async () => {
    renderPantalla('participacion')
    await screen.findByText('Debate de genética')
    expect(nombres()).toEqual(['Debate de genética', 'Proyecto integrador de biología'])
  })

  it('crear vive en Creación y unirse en Participación', async () => {
    renderPantalla('creacion')
    await screen.findByText('Proyecto de ecosistemas')
    expect(screen.getByRole('link', { name: 'Crear actividad' })).toHaveAttribute(
      'href',
      '/actividades/nueva',
    )
    expect(screen.queryByRole('link', { name: 'Unirse con clave' })).not.toBeInTheDocument()
  })

  it('Participación ofrece unirse con una clave', async () => {
    renderPantalla('participacion')
    await screen.findByText('Debate de genética')
    expect(screen.getByRole('link', { name: 'Unirse con clave' })).toHaveAttribute(
      'href',
      '/actividades/unirse',
    )
  })

  it('cada tarjeta lleva el objetivo y, arriba, la pestaña donde se quedó', async () => {
    localStorage.setItem('co3.actividad.act-2.subetapa', 'supervision/evaluacion')
    renderPantalla('supervision')
    const titulo = await screen.findByRole('heading', {
      name: 'Taller de retroalimentación entre pares',
    })
    const tarjeta = titulo.closest('a') as HTMLElement
    expect(within(tarjeta).getByText('Evaluación y retroalimentación')).toBeInTheDocument()
  })

  it('en la vista general la etiqueta antepone la etapa', async () => {
    renderPantalla('todas')
    const titulo = await screen.findByRole('heading', {
      name: 'Taller de retroalimentación entre pares',
    })
    const tarjeta = titulo.closest('a') as HTMLElement
    expect(
      within(tarjeta).getByText('Supervisión · Operación de la planeación'),
    ).toBeInTheDocument()
  })

  it('Archivadas dice el rol con el que se estuvo en cada una', async () => {
    actividades = [
      ...ACTIVIDADES_PRUEBA,
      { ...ACTIVIDADES_PRUEBA[4], id: 'x9', nombre: 'Feria archivada', fase: 'archivada' },
    ]
    renderPantalla('archivadas')
    const organizo = await screen.findByRole('heading', {
      name: 'Curso de introducción a bases de datos',
    })
    expect(
      within(organizo.closest('a') as HTMLElement).getByText('Organizador'),
    ).toBeInTheDocument()
    const participo = screen.getByRole('heading', { name: 'Feria archivada' })
    expect(
      within(participo.closest('a') as HTMLElement).getByText('Participante'),
    ).toBeInTheDocument()
  })

  it('agrupa las tarjetas por etapa y pestaña, no al azar', async () => {
    renderPantalla('todas')
    await screen.findByText('Proyecto de ecosistemas')
    const orden = nombres()
    // Creación primero, luego Supervisión, Cierre y al final las archivadas.
    expect(orden[0]).toBe('Proyecto de ecosistemas')
    expect(orden.at(-1)).toBe('Curso de introducción a bases de datos')
    expect(orden.indexOf('Proyecto integrador de biología')).toBeGreaterThan(
      orden.indexOf('Debate de genética'),
    )
  })

  it('busca por nombre sin distinguir mayúsculas ni acentos, y por clave u organizador', async () => {
    const usuario = userEvent.setup()
    renderPantalla('todas')
    await screen.findByText('Proyecto de ecosistemas')

    const busqueda = screen.getByLabelText('Buscar actividades')
    await usuario.type(busqueda, 'GENETICA')
    expect(nombres()).toEqual(['Debate de genética'])

    await usuario.clear(busqueda)
    await usuario.type(busqueda, 'BDATOS93')
    expect(nombres()).toEqual(['Curso de introducción a bases de datos'])

    await usuario.clear(busqueda)
    await usuario.type(busqueda, 'sofía')
    expect(nombres()).toEqual(['Proyecto integrador de biología'])
  })

  it('si la búsqueda no encuentra nada, ofrece limpiarla', async () => {
    const usuario = userEvent.setup()
    renderPantalla('todas')
    await screen.findByText('Proyecto de ecosistemas')
    await usuario.type(screen.getByLabelText('Buscar actividades'), 'nada que coincida')
    expect(screen.getByText('Ninguna actividad coincide con tu búsqueda.')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }))
    expect(screen.getByText('Proyecto de ecosistemas')).toBeInTheDocument()
  })

  it('sin actividades, la vista general invita a crear la primera', async () => {
    actividades = []
    renderPantalla('todas')
    expect(await screen.findByText('Todavía no tienes actividades.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Crear actividad' })).toBeInTheDocument()
  })

  it('cada consulta vacía lo dice con su propio texto', async () => {
    actividades = ACTIVIDADES_PRUEBA.filter((a) => a.rol !== 'participante')
    renderPantalla('participacion')
    expect(
      await screen.findByText('Todavía no participas en ninguna actividad.'),
    ).toBeInTheDocument()
  })
})
