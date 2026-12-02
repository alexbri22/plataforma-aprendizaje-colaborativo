import {
  CONFIGURACION_POR_DEFECTO,
  estructuraPorDefecto,
  type PeriodoReporte,
  type Ponderacion,
} from '@plataforma/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Usuario } from '../cuentas/api'
import {
  actualizarPeriodo,
  configurarFuncion,
  definirPeriodos,
  ErrorActividad,
  obtenerActividad,
  obtenerPeriodos,
} from './actividades.api'
import { formatearFecha } from './formato'
import { PantallaConfiguracion } from './PantallaConfiguracion'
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

vi.mock('./actividades.api', async () => {
  const real = await vi.importActual<typeof import('./actividades.api')>('./actividades.api')
  return {
    ...real,
    obtenerActividad: vi.fn(),
    configurarFuncion: vi.fn(),
    obtenerPeriodos: vi.fn(),
    definirPeriodos: vi.fn(),
    actualizarPeriodo: vi.fn(),
  }
})

// La estructura con la que nace toda actividad, con ids: la bitácora es un
// aspecto del Proceso colaborativo, al final.
function ponderacionPorDefecto(): Ponderacion {
  return {
    componentes: estructuraPorDefecto().map((componente, i) => ({
      id: `c-${componente.clave}`,
      clave: componente.clave,
      nombre: componente.nombre,
      peso: componente.peso,
      orden: i,
      aspectos: componente.aspectos.map((aspecto, j) => ({
        id: `a-${aspecto.clave}`,
        clave: aspecto.clave,
        nombre: aspecto.nombre,
        peso: aspecto.peso,
        orden: j,
        instrumentos: aspecto.instrumentos.map((instrumento, k) => ({
          id: `i-${aspecto.clave}-${k}`,
          ...instrumento,
          enlace: null,
          fechaPlanificada: null,
          orden: k,
          conRespuestas: false,
        })),
      })),
    })),
  }
}

vi.mock('../evaluacion/ponderacion.api', async () => {
  const real = await vi.importActual<typeof import('../evaluacion/ponderacion.api')>(
    '../evaluacion/ponderacion.api',
  )
  return { ...real, obtenerPonderacion: vi.fn(() => Promise.resolve(ponderacionPorDefecto())) }
})

// La sección de Formación (INT-01): quien organiza asigna cursos aquí.
vi.mock('../formacion/formacion.api', async () => {
  const real = await vi.importActual<typeof import('../formacion/formacion.api')>(
    '../formacion/formacion.api',
  )
  return {
    ...real,
    obtenerFormacionDeActividad: vi.fn(() =>
      Promise.resolve({
        vista: 'organiza' as const,
        puedeConfigurar: true,
        asignaciones: [],
        participantes: [],
      }),
    ),
  }
})

function renderPantalla(id: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/actividades/${id}/configuracion`]}>
        <Routes>
          <Route path="/actividades/:id/configuracion" element={<PantallaConfiguracion />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const ACTIVIDAD_BASE: Actividad = {
  id: 'act-1',
  nombre: 'Club de robótica',
  objetivo: 'Construir un brazo robótico.',
  fase: 'inscripcion',
  rol: 'organizador',
  numParticipantes: 1,
  fechaClave: 'Clave: ROBOT2XY',
  claveIngreso: 'ROBOT2XY',
  nombreOrganizador: 'Ana García López',
  capacidades: [
    'configurar_funciones',
    'ajustar_periodos',
    'cerrar_inscripcion',
    'agregar_coorganizador',
  ],
  configuracion: { ...CONFIGURACION_POR_DEFECTO },
}

function periodo(
  orden: number,
  fechaInicio: string,
  fechaFin: string,
  estado: PeriodoReporte['estado'] = 'activo',
): PeriodoReporte {
  return { id: `per-${orden}`, elemento: 'avances', orden, fechaInicio, fechaFin, estado }
}

// Calendario semanal reconocible: tres periodos de siete días y uno recortado.
const CALENDARIO_SEMANAL = [
  periodo(1, '2026-09-10', '2026-09-16'),
  periodo(2, '2026-09-17', '2026-09-23'),
  periodo(3, '2026-09-24', '2026-09-30'),
  periodo(4, '2026-10-01', '2026-10-03'),
]

describe('PantallaConfiguracion', () => {
  beforeEach(() => {
    vi.mocked(obtenerActividad).mockReset()
    vi.mocked(configurarFuncion).mockReset()
    vi.mocked(obtenerPeriodos).mockReset().mockResolvedValue([])
    vi.mocked(definirPeriodos).mockReset()
    vi.mocked(actualizarPeriodo).mockReset()
  })

  it('muestra un aviso cuando la actividad no existe', async () => {
    vi.mocked(obtenerActividad).mockRejectedValueOnce(new Error('No encontramos esta actividad.'))

    renderPantalla('no-existe')

    expect(
      await screen.findByText('No encontramos esta actividad, o ya no formas parte de ella.'),
    ).toBeInTheDocument()
  })

  it('bloquea la pantalla a quien no tiene ninguna capacidad de configurar', async () => {
    vi.mocked(obtenerActividad).mockResolvedValueOnce({
      ...ACTIVIDAD_BASE,
      rol: 'participante',
      capacidades: [],
    })

    renderPantalla(ACTIVIDAD_BASE.id)

    expect(
      await screen.findByText('No tienes permiso para planificar esta actividad.'),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Estado de Bitácora')).not.toBeInTheDocument()
  })

  it('separa la configuración en General, Calendario, Equipos y cierre, Proyecto y Proceso', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)

    renderPantalla(ACTIVIDAD_BASE.id)

    const general = await screen.findByRole('region', { name: 'General' })
    const proyecto = screen.getByRole('region', { name: 'Proyecto colaborativo' })
    const proceso = await screen.findByRole('region', { name: 'Proceso colaborativo' })
    const equiposYCierre = screen.getByRole('region', { name: 'Equipos y cierre' })
    expect(screen.getByRole('region', { name: 'Calendario' })).toBeInTheDocument()
    // La formación de equipos se configura en Creación de equipos, no aquí.
    expect(within(general).queryByLabelText('Formación de equipos')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Máximo de integrantes')).not.toBeInTheDocument()
    // Quién reconoce va con los días para reconocer, no en General.
    expect(within(general).queryByLabelText('Reconocimientos')).not.toBeInTheDocument()
    expect(within(equiposYCierre).getByLabelText('Reconocimientos')).toBeInTheDocument()
    // La bitácora va en la tabla del proceso, con su porcentaje y su calendario.
    expect(within(proyecto).queryByLabelText('Estado de Bitácora')).not.toBeInTheDocument()
    expect(await within(proceso).findByLabelText('Estado de Bitácora')).toBeInTheDocument()
    expect(within(general).queryByLabelText('Estado de Metas')).not.toBeInTheDocument()
    expect(within(proyecto).getByLabelText('Estado de Metas')).toBeInTheDocument()
    expect(within(proyecto).getByLabelText('Estado de Avances')).toBeInTheDocument()
    expect(within(proyecto).getByLabelText('Estado de Materiales')).toBeInTheDocument()
    // Asignar cursos es planear la actividad: Formación es una sección más.
    const formacion = await screen.findByRole('region', { name: 'Formación' })
    expect(within(formacion).getByRole('button', { name: 'Asignar un curso' })).toBeInTheDocument()
  })

  it('el reporte de trabajo ya no es una función aparte: no aparece en General', async () => {
    vi.mocked(obtenerActividad).mockResolvedValueOnce(ACTIVIDAD_BASE)

    renderPantalla(ACTIVIDAD_BASE.id)

    await screen.findByRole('region', { name: 'General' })
    expect(screen.queryByText('Reporte de trabajo')).not.toBeInTheDocument()
  })

  it('muestra el valor actual de cada función, tomado de la configuración de la actividad', async () => {
    vi.mocked(obtenerActividad).mockResolvedValueOnce(ACTIVIDAD_BASE)

    renderPantalla(ACTIVIDAD_BASE.id)

    const select = (await screen.findByLabelText('Estado de Bitácora')) as HTMLSelectElement
    expect(select.value).toBe('deshabilitada')
  })

  it('guarda un cambio simple y no deja ninguna etiqueta de éxito', async () => {
    const usuario = userEvent.setup()
    vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
    vi.mocked(configurarFuncion).mockResolvedValueOnce({
      ...ACTIVIDAD_BASE,
      configuracion: { ...ACTIVIDAD_BASE.configuracion, bitacora_individual: 'libre' },
    })

    renderPantalla(ACTIVIDAD_BASE.id)

    await usuario.selectOptions(
      await screen.findByLabelText('Estado de Bitácora'),
      'Habilitada, texto libre',
    )

    await waitFor(() =>
      expect(configurarFuncion).toHaveBeenCalledWith(ACTIVIDAD_BASE.id, 'bitacora_individual', {
        estado: 'libre',
      }),
    )
    // Sin etiqueta de éxito: al terminar solo desaparece "Guardando…".
    await waitFor(() => expect(screen.queryByText('Guardando…')).not.toBeInTheDocument())
    expect(screen.queryByText('Guardado')).not.toBeInTheDocument()
  })

  it('muestra el error inline si el guardado falla', async () => {
    const usuario = userEvent.setup()
    vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
    vi.mocked(configurarFuncion).mockRejectedValueOnce(
      new ErrorActividad('La planificación no puede modificarse en esta etapa.'),
    )

    renderPantalla(ACTIVIDAD_BASE.id)

    await usuario.selectOptions(
      await screen.findByLabelText('Estado de Bitácora'),
      'Habilitada, texto libre',
    )

    expect(
      await screen.findByText('La planificación no puede modificarse en esta etapa.'),
    ).toBeInTheDocument()
  })

  describe('Proyecto colaborativo: estado de metas, avances y recursos', () => {
    it('cambiar un elemento envía los tres campos, preservando los otros valores actuales', async () => {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
      vi.mocked(configurarFuncion).mockResolvedValueOnce(ACTIVIDAD_BASE)

      renderPantalla(ACTIVIDAD_BASE.id)

      await usuario.selectOptions(await screen.findByLabelText('Estado de Metas'), 'Obligatorio')

      await waitFor(() =>
        expect(configurarFuncion).toHaveBeenCalledWith(ACTIVIDAD_BASE.id, 'espacio_equipo', {
          metas: 'obligatorio',
          planeacion: 'opcional',
          avances: 'opcional',
          recursos: 'opcional',
          producto: 'opcional',
        }),
      )
    })

    it('cualquiera de los tres elementos puede deshabilitarse', async () => {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
      vi.mocked(configurarFuncion).mockResolvedValueOnce(ACTIVIDAD_BASE)

      renderPantalla(ACTIVIDAD_BASE.id)

      await usuario.selectOptions(
        await screen.findByLabelText('Estado de Materiales'),
        'Deshabilitado',
      )

      await waitFor(() =>
        expect(configurarFuncion).toHaveBeenCalledWith(ACTIVIDAD_BASE.id, 'espacio_equipo', {
          metas: 'opcional',
          planeacion: 'opcional',
          avances: 'opcional',
          recursos: 'deshabilitado',
          producto: 'opcional',
        }),
      )
    })

    // El PUT lleva los tres elementos, así que un guardado armado con datos
    // viejos pisa el cambio anterior. obtenerActividad devuelve siempre el
    // estado original: es la ventana en que la consulta aún no se refresca.
    it('dos cambios seguidos se guardan en orden y el segundo incluye el primero', async () => {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
      let terminarPrimero!: (actividad: Actividad) => void
      vi.mocked(configurarFuncion)
        .mockImplementationOnce(() => new Promise((resolver) => (terminarPrimero = resolver)))
        .mockResolvedValueOnce(ACTIVIDAD_BASE)

      renderPantalla(ACTIVIDAD_BASE.id)

      await usuario.selectOptions(await screen.findByLabelText('Estado de Metas'), 'Obligatorio')
      await usuario.selectOptions(screen.getByLabelText('Estado de Materiales'), 'Deshabilitado')

      // El segundo espera a que el primero termine: en paralelo podrían
      // llegar al servidor en cualquier orden.
      await waitFor(() => expect(configurarFuncion).toHaveBeenCalledTimes(1))
      terminarPrimero(ACTIVIDAD_BASE)

      await waitFor(() => expect(configurarFuncion).toHaveBeenCalledTimes(2))
      expect(configurarFuncion).toHaveBeenNthCalledWith(1, ACTIVIDAD_BASE.id, 'espacio_equipo', {
        metas: 'obligatorio',
        planeacion: 'opcional',
        avances: 'opcional',
        recursos: 'opcional',
        producto: 'opcional',
      })
      expect(configurarFuncion).toHaveBeenNthCalledWith(2, ACTIVIDAD_BASE.id, 'espacio_equipo', {
        metas: 'obligatorio',
        planeacion: 'opcional',
        avances: 'opcional',
        recursos: 'deshabilitado',
        producto: 'opcional',
      })
    })

    it('un guardado que falla no se cuela en el siguiente', async () => {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
      vi.mocked(configurarFuncion)
        .mockRejectedValueOnce(new ErrorActividad('No pudimos guardar este cambio.'))
        .mockResolvedValueOnce(ACTIVIDAD_BASE)

      renderPantalla(ACTIVIDAD_BASE.id)

      await usuario.selectOptions(await screen.findByLabelText('Estado de Metas'), 'Obligatorio')
      await usuario.selectOptions(screen.getByLabelText('Estado de Materiales'), 'Deshabilitado')

      await waitFor(() => expect(configurarFuncion).toHaveBeenCalledTimes(2))
      // Metas sigue como estaba en el servidor: su indicador muestra el error,
      // así que guardar Recursos no debe persistirlo a escondidas.
      expect(configurarFuncion).toHaveBeenNthCalledWith(2, ACTIVIDAD_BASE.id, 'espacio_equipo', {
        metas: 'opcional',
        planeacion: 'opcional',
        avances: 'opcional',
        recursos: 'deshabilitado',
        producto: 'opcional',
      })
    })

    it('cada elemento habilitado tiene su periodicidad; la bitácora, solo si está habilitada', async () => {
      vi.mocked(obtenerActividad).mockResolvedValueOnce(ACTIVIDAD_BASE)

      renderPantalla(ACTIVIDAD_BASE.id)

      await screen.findByLabelText('Periodicidad de Avances')
      // Acotado a Proyecto colaborativo: Proceso colaborativo también trae
      // selectores "Periodicidad de ..." por cada uno de sus aspectos.
      const proyecto = screen.getByRole('region', { name: 'Proyecto colaborativo' })
      expect(within(proyecto).getAllByRole('combobox', { name: /^Periodicidad de/ })).toHaveLength(
        5,
      )
      // La bitácora deshabilitada no ofrece su calendario (vive en el proceso).
      const proceso = await screen.findByRole('region', { name: 'Proceso colaborativo' })
      await within(proceso).findByLabelText('Estado de Bitácora')
      expect(within(proceso).queryByLabelText('Periodicidad de Bitácora')).not.toBeInTheDocument()
    })

    it('cada calendario se genera para su propio elemento', async () => {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValue({
        ...ACTIVIDAD_BASE,
        configuracion: { ...ACTIVIDAD_BASE.configuracion, bitacora_individual: 'guiada' },
      })
      vi.mocked(definirPeriodos).mockResolvedValueOnce([])

      renderPantalla(ACTIVIDAD_BASE.id)

      await usuario.selectOptions(
        await screen.findByLabelText('Periodicidad de Bitácora'),
        'Quincenal',
      )

      await waitFor(() =>
        expect(definirPeriodos).toHaveBeenCalledWith(ACTIVIDAD_BASE.id, 'bitacora', 'quincenal'),
      )
    })

    it('con Avances deshabilitado no ofrece su calendario', async () => {
      vi.mocked(obtenerActividad).mockResolvedValueOnce({
        ...ACTIVIDAD_BASE,
        configuracion: {
          ...ACTIVIDAD_BASE.configuracion,
          espacio_equipo: JSON.stringify({
            metas: 'opcional',
            planeacion: 'opcional',
            avances: 'deshabilitado',
            recursos: 'opcional',
            producto: 'opcional',
          }),
        },
      })

      renderPantalla(ACTIVIDAD_BASE.id)

      expect(await screen.findByLabelText('Periodicidad de Metas')).toBeInTheDocument()
      expect(screen.queryByLabelText('Periodicidad de Avances')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Editar calendario' })).not.toBeInTheDocument()
    })
  })

  describe('Proyecto colaborativo: calendario de avances', () => {
    it('sin calendario muestra "Sin calendario" y no ofrece editarlo', async () => {
      vi.mocked(obtenerActividad).mockResolvedValueOnce(ACTIVIDAD_BASE)

      renderPantalla(ACTIVIDAD_BASE.id)

      const select = (await screen.findByLabelText('Periodicidad de Avances')) as HTMLSelectElement
      await waitFor(() => expect(select.value).toBe('ninguna'))
      expect(screen.queryByRole('button', { name: 'Editar calendario' })).not.toBeInTheDocument()
    })

    it('con calendario deduce la periodicidad y muestra las fechas de los avances activos', async () => {
      vi.mocked(obtenerActividad).mockResolvedValueOnce(ACTIVIDAD_BASE)
      vi.mocked(obtenerPeriodos).mockResolvedValue(CALENDARIO_SEMANAL)

      renderPantalla(ACTIVIDAD_BASE.id)

      const select = (await screen.findByLabelText('Periodicidad de Avances')) as HTMLSelectElement
      await waitFor(() => expect(select.value).toBe('semanal'))
      expect(screen.getByText(formatearFecha('2026-09-10'))).toBeInTheDocument()
      expect(screen.getByText(formatearFecha('2026-10-03'))).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Editar calendario' })).toBeEnabled()
    })

    it('elegir una periodicidad sin calendario previo lo genera sin pedir confirmación', async () => {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
      vi.mocked(definirPeriodos).mockResolvedValueOnce(CALENDARIO_SEMANAL)

      renderPantalla(ACTIVIDAD_BASE.id)

      await usuario.selectOptions(
        await screen.findByLabelText('Periodicidad de Avances'),
        'Semanal',
      )

      await waitFor(() =>
        expect(definirPeriodos).toHaveBeenCalledWith(ACTIVIDAD_BASE.id, 'avances', 'semanal'),
      )
    })

    it('con calendario previo pide confirmación antes de reemplazarlo', async () => {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
      vi.mocked(obtenerPeriodos).mockResolvedValue(CALENDARIO_SEMANAL)
      vi.mocked(definirPeriodos).mockResolvedValueOnce([])

      renderPantalla(ACTIVIDAD_BASE.id)

      const select = await screen.findByLabelText('Periodicidad de Avances')
      await waitFor(() => expect(select).toHaveValue('semanal'))
      await usuario.selectOptions(select, 'Mensual')

      expect(
        screen.getByText(
          /reemplaza las 4 revisiones actuales, incluidas las que ajustaste o cancelaste/,
        ),
      ).toBeInTheDocument()
      expect(definirPeriodos).not.toHaveBeenCalled()

      await usuario.click(screen.getByRole('button', { name: 'Reemplazar calendario' }))

      await waitFor(() =>
        expect(definirPeriodos).toHaveBeenCalledWith(ACTIVIDAD_BASE.id, 'avances', 'mensual'),
      )
    })

    it('"Mantener el actual" descarta el cambio sin llamar al servidor', async () => {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
      vi.mocked(obtenerPeriodos).mockResolvedValue(CALENDARIO_SEMANAL)

      renderPantalla(ACTIVIDAD_BASE.id)

      const select = await screen.findByLabelText('Periodicidad de Avances')
      await waitFor(() => expect(select).toHaveValue('semanal'))
      await usuario.selectOptions(select, 'Quincenal')
      await usuario.click(screen.getByRole('button', { name: 'Mantener el actual' }))

      expect(definirPeriodos).not.toHaveBeenCalled()
      expect(
        screen.queryByRole('button', { name: 'Reemplazar calendario' }),
      ).not.toBeInTheDocument()
    })

    it('quitar el calendario avisa que borra las revisiones actuales', async () => {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
      vi.mocked(obtenerPeriodos).mockResolvedValue(CALENDARIO_SEMANAL)
      vi.mocked(definirPeriodos).mockResolvedValueOnce([])

      renderPantalla(ACTIVIDAD_BASE.id)

      const select = await screen.findByLabelText('Periodicidad de Avances')
      await waitFor(() => expect(select).toHaveValue('semanal'))
      await usuario.selectOptions(select, 'Sin calendario')

      expect(
        screen.getByText('Quitar el calendario borra las 4 revisiones actuales.'),
      ).toBeInTheDocument()
      await usuario.click(screen.getByRole('button', { name: 'Reemplazar calendario' }))
      await waitFor(() =>
        expect(definirPeriodos).toHaveBeenCalledWith(ACTIVIDAD_BASE.id, 'avances', 'ninguna'),
      )
    })

    it('muestra el error del servidor si no puede generar el calendario', async () => {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
      vi.mocked(definirPeriodos).mockRejectedValueOnce(
        new ErrorActividad('Esa periodicidad genera más de 120 periodos.'),
      )

      renderPantalla(ACTIVIDAD_BASE.id)

      await usuario.selectOptions(
        await screen.findByLabelText('Periodicidad de Avances'),
        'Semanal',
      )

      expect(
        await screen.findByText('Esa periodicidad genera más de 120 periodos.'),
      ).toBeInTheDocument()
    })
  })

  describe('panel de calendario de avances', () => {
    async function abrirPanel(periodos = CALENDARIO_SEMANAL) {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValue(ACTIVIDAD_BASE)
      vi.mocked(obtenerPeriodos).mockResolvedValue(periodos)
      renderPantalla(ACTIVIDAD_BASE.id)

      const boton = await screen.findByRole('button', { name: 'Editar calendario' })
      await waitFor(() => expect(boton).toBeEnabled())
      await usuario.click(boton)
      return {
        usuario,
        panel: await screen.findByRole('dialog', { name: 'Calendario de avances' }),
      }
    }

    it('lista cada avance con sus fechas', async () => {
      const { panel } = await abrirPanel()

      const avance2 = within(panel).getByRole('group', { name: 'Revisión 2' })
      expect(within(avance2).getByLabelText('Inicio')).toHaveValue('2026-09-17')
      expect(within(avance2).getByLabelText('Fin')).toHaveValue('2026-09-23')
      expect(within(panel).getAllByRole('group')).toHaveLength(4)
    })

    it('cancela un avance sin borrarlo: sigue visible y se puede reactivar', async () => {
      const { usuario, panel } = await abrirPanel([
        CALENDARIO_SEMANAL[0],
        periodo(2, '2026-09-17', '2026-09-23', 'cancelado'),
        ...CALENDARIO_SEMANAL.slice(2),
      ])
      vi.mocked(actualizarPeriodo).mockResolvedValue(
        periodo(3, '2026-09-24', '2026-09-30', 'cancelado'),
      )

      const avance2 = within(panel).getByRole('group', { name: 'Revisión 2' })
      expect(within(avance2).getByText('Cancelada')).toBeInTheDocument()
      expect(within(avance2).getByLabelText('Inicio')).toBeDisabled()

      await usuario.click(within(avance2).getByRole('button', { name: 'Reactivar la revisión 2' }))
      await waitFor(() =>
        expect(actualizarPeriodo).toHaveBeenCalledWith(ACTIVIDAD_BASE.id, 'per-2', {
          estado: 'activo',
        }),
      )

      const avance3 = within(panel).getByRole('group', { name: 'Revisión 3' })
      await usuario.click(within(avance3).getByRole('button', { name: 'Cancelar la revisión 3' }))
      await waitFor(() =>
        expect(actualizarPeriodo).toHaveBeenCalledWith(ACTIVIDAD_BASE.id, 'per-3', {
          estado: 'cancelado',
        }),
      )
    })

    it('guarda las fechas nuevas de un avance solo cuando cambiaron y son válidas', async () => {
      const { usuario, panel } = await abrirPanel()
      vi.mocked(actualizarPeriodo).mockResolvedValue(CALENDARIO_SEMANAL[0])

      const avance1 = within(panel).getByRole('group', { name: 'Revisión 1' })
      const guardar = within(avance1).getByRole('button', {
        name: 'Guardar fechas de la revisión 1',
      })
      expect(guardar).toBeDisabled()

      fireEvent.change(within(avance1).getByLabelText('Fin'), { target: { value: '2026-09-01' } })
      expect(guardar).toBeDisabled()
      expect(within(avance1).getByText('Debe ser igual o posterior al inicio.')).toBeInTheDocument()

      fireEvent.change(within(avance1).getByLabelText('Fin'), { target: { value: '2026-09-14' } })
      expect(guardar).toBeEnabled()
      await usuario.click(guardar)

      await waitFor(() =>
        expect(actualizarPeriodo).toHaveBeenCalledWith(ACTIVIDAD_BASE.id, 'per-1', {
          fechaInicio: '2026-09-10',
          fechaFin: '2026-09-14',
        }),
      )
    })

    it('muestra el error del servidor, por ejemplo un traslape', async () => {
      const { usuario, panel } = await abrirPanel()
      vi.mocked(actualizarPeriodo).mockRejectedValueOnce(
        new ErrorActividad('Estas fechas se traslapan con el periodo 2.'),
      )

      const avance1 = within(panel).getByRole('group', { name: 'Revisión 1' })
      fireEvent.change(within(avance1).getByLabelText('Fin'), { target: { value: '2026-09-20' } })
      await usuario.click(
        within(avance1).getByRole('button', { name: 'Guardar fechas de la revisión 1' }),
      )

      expect(
        await within(panel).findByText('Estas fechas se traslapan con el periodo 2.'),
      ).toBeInTheDocument()
    })

    it('se cierra con el botón Cerrar', async () => {
      const { usuario, panel } = await abrirPanel()

      await usuario.click(within(panel).getByRole('button', { name: 'Cerrar' }))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  describe('en desarrollo: solo se puede ajustar el calendario', () => {
    const EN_DESARROLLO: Actividad = {
      ...ACTIVIDAD_BASE,
      fase: 'desarrollo',
      capacidades: ['ajustar_periodos', 'agregar_coorganizador'],
    }

    it('deshabilita las funciones y los estados, y lo explica', async () => {
      vi.mocked(obtenerActividad).mockResolvedValueOnce(EN_DESARROLLO)
      vi.mocked(obtenerPeriodos).mockResolvedValue(CALENDARIO_SEMANAL)

      renderPantalla(ACTIVIDAD_BASE.id)

      expect(await screen.findByLabelText('Estado de Bitácora')).toBeDisabled()
      expect(screen.getByLabelText('Estado de Metas')).toBeDisabled()
      expect(await screen.findByLabelText('Periodicidad de Avances')).toBeDisabled()
      expect(
        screen.getByText(/Las funciones ya no pueden cambiarse en esta etapa/),
      ).toBeInTheDocument()
    })

    it('pero permite abrir el calendario y cancelar un avance', async () => {
      const usuario = userEvent.setup()
      vi.mocked(obtenerActividad).mockResolvedValueOnce(EN_DESARROLLO)
      vi.mocked(obtenerPeriodos).mockResolvedValue(CALENDARIO_SEMANAL)
      vi.mocked(actualizarPeriodo).mockResolvedValue(CALENDARIO_SEMANAL[2])

      renderPantalla(ACTIVIDAD_BASE.id)

      const boton = await screen.findByRole('button', { name: 'Editar calendario' })
      await waitFor(() => expect(boton).toBeEnabled())
      await usuario.click(boton)
      await usuario.click(screen.getByRole('button', { name: 'Cancelar la revisión 3' }))

      await waitFor(() =>
        expect(actualizarPeriodo).toHaveBeenCalledWith(ACTIVIDAD_BASE.id, 'per-3', {
          estado: 'cancelado',
        }),
      )
    })
  })

  it('en desarrollo permite cambiar funciones, avisa de la condición y no deja regenerar un calendario', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue({
      ...ACTIVIDAD_BASE,
      fase: 'desarrollo',
      capacidades: ['ajustar_funciones', 'ajustar_periodos', 'agregar_coorganizador'],
    })
    vi.mocked(obtenerPeriodos).mockResolvedValue(CALENDARIO_SEMANAL)

    renderPantalla(ACTIVIDAD_BASE.id)

    expect(await screen.findByText(/La actividad ya está en marcha/)).toBeInTheDocument()
    expect(screen.queryByText(/Las funciones ya no pueden cambiarse/)).not.toBeInTheDocument()
    expect(await screen.findByLabelText('Estado de Bitácora')).toBeEnabled()
    // Avances ya tiene calendario: regenerarlo perdería los ajustes.
    await waitFor(() => expect(screen.getByLabelText('Periodicidad de Avances')).toBeDisabled())
    // Metas no tiene: crearlo no descarta nada.
    expect(screen.getByLabelText('Periodicidad de Metas')).toBeEnabled()
  })

  it('en desarrollo muestra deshabilitada, con su motivo, la opción que ya no se puede elegir', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue({
      ...ACTIVIDAD_BASE,
      fase: 'desarrollo',
      capacidades: ['ajustar_funciones', 'ajustar_periodos'],
      opcionesBloqueadas: {
        'espacio_equipo:metas': { opciones: ['deshabilitado'], motivo: 'ya tiene contenido' },
      },
    })

    renderPantalla(ACTIVIDAD_BASE.id)

    const metas = await screen.findByLabelText('Estado de Metas')
    const opcion = within(metas).getByRole('option', { name: 'Deshabilitado (ya tiene contenido)' })
    expect(opcion).toBeDisabled()
    // Avances no tiene contenido: se puede deshabilitar.
    expect(
      within(screen.getByLabelText('Estado de Avances')).getByRole('option', {
        name: 'Deshabilitado',
      }),
    ).toBeEnabled()
  })

  it('en desarrollo, el inicio y la inscripción quedan fijos y el término se puede mover', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue({
      ...ACTIVIDAD_BASE,
      fase: 'desarrollo',
      capacidades: ['ajustar_funciones', 'ajustar_periodos', 'ajustar_fechas'],
      fechaInicio: '2026-10-01',
      fechaTermino: '2026-12-30',
      fechaLimiteInscripcion: '2026-09-30',
      plazoCierreDias: 14,
      numeroEquiposEsperado: 3,
    })

    renderPantalla(ACTIVIDAD_BASE.id)

    expect(await screen.findByLabelText('Fecha de inicio')).toBeDisabled()
    expect(screen.getByLabelText('Fecha límite de inscripción')).toBeDisabled()
    expect(screen.getByLabelText('Fecha de término')).toBeEnabled()
    expect(
      screen.getByText(/El inicio ya no se mueve: el trabajo en equipo ya empezó/),
    ).toBeInTheDocument()
  })

  it('se ubica en la pestaña Planeación de Creación, también durante la Supervisión', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue({
      ...ACTIVIDAD_BASE,
      fase: 'desarrollo',
      capacidades: ['ajustar_periodos'],
    })
    renderPantalla(ACTIVIDAD_BASE.id)

    expect(await screen.findByRole('link', { name: 'Planeación' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Descripción' })).toHaveAttribute(
      'href',
      `/actividades/${ACTIVIDAD_BASE.id}/creacion/descripcion`,
    )
  })
})
