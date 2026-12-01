import type { AccionActividad, Equipo, ListaEquipos } from '@plataforma/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  configurarFuncion,
  fijarLimitesEquipo,
  obtenerActividad,
} from '../actividades/actividades.api'
import type { Actividad } from '../actividades'
import type { Usuario } from '../cuentas/api'
import {
  asignarIntegrante,
  cerrarFormacion,
  crearEquipo,
  editarEquipo,
  eliminarEquipo,
  ErrorEquipos,
  generarPropuesta,
  intercambiarIntegrantes,
  obtenerEquipos,
  retirarIntegrante,
} from './equipos.api'
import { PantallaEquipos } from './PantallaEquipos'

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

vi.mock('../actividades/actividades.api', async () => {
  const real = await vi.importActual<typeof import('../actividades/actividades.api')>(
    '../actividades/actividades.api',
  )
  return {
    ...real,
    obtenerActividad: vi.fn(),
    configurarFuncion: vi.fn(),
    fijarLimitesEquipo: vi.fn(),
  }
})

vi.mock('./equipos.api', async () => {
  const real = await vi.importActual<typeof import('./equipos.api')>('./equipos.api')
  return {
    ...real,
    obtenerEquipos: vi.fn(),
    crearEquipo: vi.fn(),
    asignarIntegrante: vi.fn(),
    retirarIntegrante: vi.fn(),
    editarEquipo: vi.fn(),
    eliminarEquipo: vi.fn(),
    cerrarFormacion: vi.fn(),
    generarPropuesta: vi.fn(),
    intercambiarIntegrantes: vi.fn(),
  }
})

// Casi todo lo de esta pantalla es de Conformación de equipos (armar,
// editar, reasignar); Equipos es la vista para entrar a cada espacio.
function renderPantalla(id = 'act-1', vista: 'conformacion' | 'equipos' = 'conformacion') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/actividades/${id}/${vista}`]}>
        <Routes>
          <Route path="/actividades/:id/:vista" element={<PantallaEquipos vista={vista} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function actividad(
  sobrescribir: Partial<Actividad> & { capacidades: AccionActividad[] },
): Actividad {
  return {
    id: 'act-1',
    nombre: 'Club de robótica',
    objetivo: 'Construir un brazo robótico.',
    fase: 'formacion_equipos',
    rol: 'participante',
    numParticipantes: 3,
    fechaClave: 'Clave: ROBOT2XY',
    nombreOrganizador: 'Ana García López',
    configuracion: { formacion_equipos: 'autogestionado' },
    ...sobrescribir,
  }
}

const YO = 'm-yo'

function equipo(id: string, nombre: string, integrantes: Equipo['integrantes'] = []): Equipo {
  return { id, nombre, descripcionActividad: null, formaDeTrabajo: null, integrantes }
}

// El nombre es un enlace al perfil y "(tú)" queda fuera de él, así que el texto
// completo está repartido entre dos nodos: se compara el del elemento que lo
// contiene sin que un hijo lo contenga ya entero.
function textoCompleto(texto: string) {
  return (_: string, elemento: Element | null) =>
    elemento?.textContent === texto &&
    !Array.from(elemento.children).some((hijo) => hijo.textContent === texto)
}

const persona = (
  idMembresia: string,
  nombre: string,
  rol: 'participante' | 'organizador' = 'participante',
) => ({
  idMembresia,
  idUsuario: `u-${idMembresia}`,
  nombre,
  rol,
})

const SIN_LIMITES = { minimo: null, maximo: null }

function lista(equipos: Equipo[], sinEquipo: ListaEquipos['sinEquipo'] = []): ListaEquipos {
  return { idMiMembresia: YO, limites: SIN_LIMITES, equipos, sinEquipo }
}

describe('PantallaEquipos', () => {
  beforeEach(() => {
    for (const mock of [
      obtenerActividad,
      configurarFuncion,
      fijarLimitesEquipo,
      obtenerEquipos,
      crearEquipo,
      asignarIntegrante,
      retirarIntegrante,
      editarEquipo,
      eliminarEquipo,
      cerrarFormacion,
      generarPropuesta,
      intercambiarIntegrantes,
    ]) {
      vi.mocked(mock).mockReset()
    }
  })

  describe('participante con la formación autogestionada', () => {
    beforeEach(() => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({ capacidades: ['elegir_equipo', 'editar_equipo'] }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista(
          [
            equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez'), persona('m3', 'Eva Ruiz')]),
            equipo('e2', 'Beta'),
          ],
          [{ idMembresia: YO, idUsuario: `u-${YO}`, nombre: 'Ana García' }],
        ),
      )
    })

    it('nombra cómo se forman los equipos y lista quiénes no tienen equipo', async () => {
      renderPantalla()

      expect(await screen.findByText('Cada quien elige su equipo')).toBeInTheDocument()
      expect(screen.getByText('Sin equipo (1)')).toBeInTheDocument()
      expect(screen.getByText(textoCompleto('Ana García (tú)'))).toBeInTheDocument()
      // Cada nombre lleva al perfil de esa persona. El menú lateral también
      // nombra a quien tiene la sesión, así que se miran solo los enlaces a
      // perfiles.
      const perfiles = screen
        .getAllByRole('link')
        .filter((enlace) => enlace.getAttribute('href')?.startsWith('/usuarios/'))
        .map((enlace) => [enlace.textContent, enlace.getAttribute('href')])
      expect(perfiles).toEqual(
        expect.arrayContaining([
          ['Ana García', `/usuarios/u-${YO}`],
          ['Luis Pérez', '/usuarios/u-m2'],
          ['Eva Ruiz', '/usuarios/u-m3'],
        ]),
      )
    })

    it('ofrece unirse a un equipo y crear uno; no ofrece acciones de quien organiza', async () => {
      renderPantalla()

      expect(
        await screen.findByRole('button', { name: 'Crear equipo y unirme' }),
      ).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: 'Unirme' })).toHaveLength(2)
      expect(screen.queryByRole('button', { name: 'Confirmar equipos' })).not.toBeInTheDocument()
      expect(screen.queryByText('Asignación de personas')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument()
    })

    it('unirse llama a la API con la propia membresía', async () => {
      vi.mocked(asignarIntegrante).mockResolvedValue(equipo('e2', 'Beta'))
      const usuario = userEvent.setup()
      renderPantalla()

      const botones = await screen.findAllByRole('button', { name: 'Unirme' })
      await usuario.click(botones[1])

      await waitFor(() => expect(asignarIntegrante).toHaveBeenCalledWith('e2', YO))
    })

    it('crear un equipo envía el nombre recortado', async () => {
      vi.mocked(crearEquipo).mockResolvedValue(equipo('e3', 'Gamma'))
      const usuario = userEvent.setup()
      renderPantalla()

      // El formulario está cerrado de entrada: se abre con su botón.
      await usuario.click(await screen.findByRole('button', { name: 'Crear equipo y unirme' }))
      await usuario.type(screen.getByLabelText('Nombre del equipo'), '  Gamma ')
      await usuario.click(screen.getByRole('button', { name: 'Crear equipo y unirme' }))

      await waitFor(() => expect(crearEquipo).toHaveBeenCalledWith('act-1', 'Gamma'))
    })

    it('muestra el mensaje del servidor si la acción falla', async () => {
      vi.mocked(crearEquipo).mockRejectedValue(
        new ErrorEquipos('Ya existe un equipo con ese nombre en esta actividad.'),
      )
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Crear equipo y unirme' }))
      await usuario.type(screen.getByLabelText('Nombre del equipo'), 'Alfa')
      await usuario.click(screen.getByRole('button', { name: 'Crear equipo y unirme' }))

      expect(
        await screen.findByText('Ya existe un equipo con ese nombre en esta actividad.'),
      ).toBeInTheDocument()
    })
  })

  it('un participante que ya tiene equipo puede salir o moverse; y edita el suyo', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue(
      actividad({ capacidades: ['elegir_equipo', 'editar_equipo'] }),
    )
    vi.mocked(obtenerEquipos).mockResolvedValue(
      lista([
        equipo('e1', 'Alfa', [persona(YO, 'Ana García'), persona('m2', 'Luis Pérez')]),
        equipo('e2', 'Beta'),
      ]),
    )
    vi.mocked(retirarIntegrante).mockResolvedValue(equipo('e1', 'Alfa'))
    const usuario = userEvent.setup()
    renderPantalla()

    await screen.findByText(textoCompleto('Ana García (tú)'))
    // Solo el equipo propio es editable.
    expect(screen.getAllByRole('button', { name: 'Editar' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Unirme' })).toHaveLength(1)

    await usuario.click(screen.getByRole('button', { name: 'Salir del equipo' }))

    await waitFor(() => expect(retirarIntegrante).toHaveBeenCalledWith('e1', YO))
  })

  it('con la formación manual el participante solo consulta', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue(
      actividad({
        capacidades: ['editar_equipo'],
        configuracion: { formacion_equipos: 'manual' },
      }),
    )
    vi.mocked(obtenerEquipos).mockResolvedValue(
      lista(
        [equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')])],
        [{ idMembresia: YO, idUsuario: `u-${YO}`, nombre: 'Ana García' }],
      ),
    )
    renderPantalla()

    expect(await screen.findByText('Tú asignas los equipos')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Unirme|Crear equipo/ })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Nombre del equipo')).not.toBeInTheDocument()
  })

  describe('quien organiza', () => {
    const capacidadesOrganizador: AccionActividad[] = [
      'formar_equipos',
      'asignar_integrantes',
      'cerrar_formacion',
      'elegir_equipo',
      'editar_equipo',
    ]

    beforeEach(() => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          rol: 'organizador',
          capacidades: capacidadesOrganizador,
          configuracion: { formacion_equipos: 'manual' },
        }),
      )
    })

    it('crea equipos sin unirse, y asigna con un selector por persona', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista(
          [equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')]), equipo('e2', 'Beta')],
          [{ idMembresia: 'm3', idUsuario: 'u-m3', nombre: 'Eva Ruiz' }],
        ),
      )
      vi.mocked(asignarIntegrante).mockResolvedValue(equipo('e2', 'Beta'))
      const usuario = userEvent.setup()
      renderPantalla()

      expect(await screen.findByRole('button', { name: 'Crear equipo' })).toBeInTheDocument()
      const selector = screen.getByLabelText('Equipo de Eva Ruiz')
      await usuario.selectOptions(selector, 'Beta')

      await waitFor(() => expect(asignarIntegrante).toHaveBeenCalledWith('e2', 'm3'))
    })

    it('en formación se puede dejar a un participante sin equipo; en desarrollo ya no', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')])]),
      )
      const { unmount } = renderPantalla()
      const enFormacion = await screen.findByLabelText('Equipo de Luis Pérez')
      expect(within(enFormacion).getByRole('option', { name: 'Sin equipo' })).toBeEnabled()
      unmount()

      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          fase: 'desarrollo',
          rol: 'organizador',
          capacidades: ['asignar_integrantes'],
        }),
      )
      renderPantalla()
      const enDesarrollo = await screen.findByLabelText('Equipo de Luis Pérez')
      expect(within(enDesarrollo).getByRole('option', { name: 'Sin equipo' })).toBeDisabled()
    })

    it('el cierre de la formación se confirma y resume cuántos quedan sin equipo', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista(
          [equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')])],
          [
            { idMembresia: 'm3', idUsuario: 'u-m3', nombre: 'Eva Ruiz' },
            { idMembresia: 'm4', idUsuario: 'u-m4', nombre: 'Tomás Gil' },
          ],
        ),
      )
      vi.mocked(cerrarFormacion).mockResolvedValue(actividad({ capacidades: [] }))
      const usuario = userEvent.setup()
      renderPantalla()

      expect(await screen.findByText('2 sin equipo')).toBeInTheDocument()
      await usuario.click(screen.getByRole('button', { name: 'Confirmar equipos' }))
      expect(cerrarFormacion).not.toHaveBeenCalled()
      await usuario.click(screen.getByRole('button', { name: 'Sí, confirmar equipos' }))

      await waitFor(() => expect(cerrarFormacion).toHaveBeenCalledWith('act-1'))
    })

    it('las acciones de la formación van en una sola barra, no en una tarjeta por botón', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([equipo('e1', 'Alfa')]))
      renderPantalla()

      await screen.findByRole('button', { name: 'Confirmar equipos' })
      expect(screen.queryByRole('heading', { name: 'Confirmar equipos' })).not.toBeInTheDocument()
      expect(
        screen.queryByRole('heading', { name: 'Propuesta del sistema' }),
      ).not.toBeInTheDocument()
    })

    it('cerrar pregunta en la misma barra y se puede cancelar', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([equipo('e1', 'Alfa')]))
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Confirmar equipos' }))
      expect(screen.getByText('¿Confirmar los equipos?')).toBeInTheDocument()
      await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))

      expect(screen.queryByText('¿Confirmar los equipos?')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Confirmar equipos' })).toBeInTheDocument()
      expect(cerrarFormacion).not.toHaveBeenCalled()
    })

    it('sin equipos no se puede cerrar la formación', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
      renderPantalla()

      await screen.findByText(/^Aún no hay equipos\./)
      expect(screen.getByRole('button', { name: 'Confirmar equipos' })).toBeDisabled()
      expect(screen.getByText(/^Aún no hay equipos\./)).toBeInTheDocument()
    })

    it('elimina un equipo, aunque tenga integrantes, desde su panel y tras confirmar', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')]), equipo('e2', 'Beta')]),
      )
      vi.mocked(eliminarEquipo).mockResolvedValue(undefined)
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click((await screen.findAllByRole('button', { name: 'Editar' }))[0])
      const panel = await screen.findByRole('dialog')
      await usuario.click(within(panel).getByRole('button', { name: 'Eliminar equipo' }))
      expect(eliminarEquipo).not.toHaveBeenCalled()
      expect(
        within(panel).getByText('¿Eliminar este equipo? Sus integrantes quedan sin equipo.'),
      ).toBeInTheDocument()
      await usuario.click(within(panel).getByRole('button', { name: 'Sí, eliminar' }))

      await waitFor(() => expect(eliminarEquipo).toHaveBeenCalledWith('e1'))
    })

    it('desde el panel se agregan y se quitan integrantes', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista(
          [equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez'), persona('m3', 'Eva Ruiz')])],
          [{ idMembresia: 'm9', idUsuario: 'u-m9', nombre: 'Tomás Gil' }],
        ),
      )
      vi.mocked(asignarIntegrante).mockResolvedValue(equipo('e1', 'Alfa'))
      vi.mocked(retirarIntegrante).mockResolvedValue(equipo('e1', 'Alfa'))
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Editar' }))
      const panel = await screen.findByRole('dialog')
      expect(within(panel).getByText('Integrantes (2)')).toBeInTheDocument()

      await usuario.click(within(panel).getByRole('button', { name: 'Quitar a Luis Pérez' }))
      await waitFor(() => expect(retirarIntegrante).toHaveBeenCalledWith('e1', 'm2'))

      await usuario.selectOptions(within(panel).getByLabelText('Agregar persona'), 'Tomás Gil')
      await waitFor(() => expect(asignarIntegrante).toHaveBeenCalledWith('e1', 'm9'))
    })

    it('el panel muestra el error del servidor dentro del panel', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista(
          [equipo('e1', 'Alfa')],
          [{ idMembresia: 'm9', idUsuario: 'u-m9', nombre: 'Tomás Gil' }],
        ),
      )
      vi.mocked(asignarIntegrante).mockRejectedValue(
        new ErrorEquipos('Este equipo ya tiene el máximo de 1 integrante.'),
      )
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Editar' }))
      const panel = await screen.findByRole('dialog')
      await usuario.selectOptions(within(panel).getByLabelText('Agregar persona'), 'Tomás Gil')

      expect(
        await within(panel).findByText('Este equipo ya tiene el máximo de 1 integrante.'),
      ).toBeInTheDocument()
    })

    it('un participante solo ve los datos de su equipo: ni integrantes ni eliminar', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({ capacidades: ['elegir_equipo', 'editar_equipo'] }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([equipo('e1', 'Alfa', [persona(YO, 'Ana García')])]),
      )
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Editar' }))
      const panel = await screen.findByRole('dialog')
      expect(within(panel).getByLabelText('Nombre del equipo')).toBeInTheDocument()
      expect(within(panel).queryByText(/Integrantes/)).not.toBeInTheDocument()
      expect(
        within(panel).queryByRole('button', { name: 'Eliminar equipo' }),
      ).not.toBeInTheDocument()
    })

    it('la formación se configura ahí mismo, en un panel, sin ir a otra pantalla', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
      vi.mocked(configurarFuncion).mockResolvedValue(actividad({ capacidades: [] }))
      vi.mocked(fijarLimitesEquipo).mockResolvedValue(actividad({ capacidades: [] }))
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          rol: 'organizador',
          capacidades: ['configurar_funciones', 'formar_equipos'],
          configuracion: { formacion_equipos: 'manual' },
        }),
      )
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Ajustes de formación' }))
      const panel = await screen.findByRole('dialog')
      expect(within(panel).getByLabelText('Cómo se forman')).toHaveValue('manual')

      await usuario.selectOptions(
        within(panel).getByLabelText('Cómo se forman'),
        'Cada quien elige su equipo',
      )
      await waitFor(() =>
        expect(configurarFuncion).toHaveBeenCalledWith('act-1', 'formacion_equipos', {
          estado: 'autogestionado',
        }),
      )

      await usuario.type(within(panel).getByLabelText('Máximo de integrantes'), '4')
      await usuario.tab()
      await waitFor(() => expect(fijarLimitesEquipo).toHaveBeenCalledWith('act-1', { maximo: 4 }))
    })

    it('también se puede configurar durante la inscripción, antes de que empiece la formación', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          fase: 'inscripcion',
          rol: 'organizador',
          capacidades: ['configurar_funciones'],
        }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
      renderPantalla()

      expect(
        await screen.findByText('Los equipos se forman al cerrar la inscripción.'),
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Ajustes de formación' })).toBeInTheDocument()
    })

    it('un valor de tamaño inválido se rechaza en el campo, sin llamar al servidor', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({ rol: 'organizador', capacidades: ['configurar_funciones'] }),
      )
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Ajustes de formación' }))
      const panel = await screen.findByRole('dialog')
      await usuario.type(within(panel).getByLabelText('Máximo de integrantes'), '0')
      await usuario.tab()

      expect(await within(panel).findByText(/Escribe un entero de 1 a 100/)).toBeInTheDocument()
      expect(fijarLimitesEquipo).not.toHaveBeenCalled()
    })

    it('sin configurar_funciones no se ofrece configurar la formación', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({ rol: 'organizador', capacidades: ['formar_equipos'] }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
      renderPantalla()

      await screen.findByText('Cada quien elige su equipo')
      expect(screen.queryByRole('button', { name: 'Ajustes de formación' })).not.toBeInTheDocument()
    })

    it('puede integrar un equipo y salir de él; los participantes no salen', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([
          equipo('e1', 'Alfa', [
            persona(YO, 'Olga Prueba', 'organizador'),
            persona('m2', 'Luis Pérez'),
          ]),
          equipo('e2', 'Beta'),
        ]),
      )
      vi.mocked(retirarIntegrante).mockResolvedValue(equipo('e1', 'Alfa'))
      const usuario = userEvent.setup()
      renderPantalla()

      expect(await screen.findByText(textoCompleto('Olga Prueba (tú)'))).toBeInTheDocument()
      expect(screen.getByText('Organiza')).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: 'Unirme' })).toHaveLength(1)
      await usuario.click(screen.getByRole('button', { name: 'Salir del equipo' }))

      await waitFor(() => expect(retirarIntegrante).toHaveBeenCalledWith('e1', YO))
    })

    it('edita el nombre, la descripción y la forma de trabajo en un panel lateral', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([equipo('e1', 'Alfa')]))
      vi.mocked(editarEquipo).mockResolvedValue(equipo('e1', 'Alfa 2'))
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Editar' }))
      const panel = await screen.findByRole('dialog')
      const nombre = within(panel).getByLabelText('Nombre del equipo')
      await usuario.clear(nombre)
      await usuario.type(nombre, 'Alfa 2')
      await usuario.type(within(panel).getByLabelText('Cómo van a trabajar'), 'Reunión semanal')
      await usuario.click(within(panel).getByRole('button', { name: 'Guardar' }))

      await waitFor(() =>
        expect(editarEquipo).toHaveBeenCalledWith('e1', {
          nombre: 'Alfa 2',
          descripcionActividad: null,
          formaDeTrabajo: 'Reunión semanal',
        }),
      )
    })
  })

  it('avisa, sin impedirlo, de un equipo con un solo integrante', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue(actividad({ capacidades: [] }))
    vi.mocked(obtenerEquipos).mockResolvedValue(
      lista([equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')])]),
    )
    renderPantalla()

    expect(await screen.findByText('Un solo integrante')).toBeInTheDocument()
  })

  describe('estados vacíos: cada uno nombra su causa', () => {
    it('durante la inscripción, dice que la formación aún no empieza', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({ fase: 'inscripcion', capacidades: [] }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
      renderPantalla()

      expect(
        await screen.findByText('Los equipos se forman al cerrar la inscripción.'),
      ).toBeInTheDocument()
    })

    it('en formación sin permiso para crear, no ofrece la acción', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({ capacidades: [], configuracion: { formacion_equipos: 'manual' } }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
      renderPantalla()

      expect(await screen.findByText(/^Aún no hay equipos\./)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Crear equipo/ })).not.toBeInTheDocument()
    })
  })

  it('en una actividad archivada indica que es de solo lectura', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue(actividad({ fase: 'archivada', capacidades: [] }))
    vi.mocked(obtenerEquipos).mockResolvedValue(
      lista([equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')])]),
    )
    renderPantalla()

    expect(await screen.findByText('Actividad archivada: solo lectura.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Unirme|Editar|Eliminar/ })).not.toBeInTheDocument()
  })

  describe('propuesta del sistema', () => {
    const capacidades: AccionActividad[] = [
      'formar_equipos',
      'asignar_integrantes',
      'cerrar_formacion',
      'elegir_equipo',
      'editar_equipo',
      'generar_propuesta_equipos',
    ]

    function propuesta(numeroEquipos: number, esperado: number) {
      return {
        idMiMembresia: YO,
        limites: SIN_LIMITES,
        equipos: [],
        sinEquipo: [],
        semilla: 4242,
        numeroEquipos,
        numeroEquiposEsperado: esperado,
      }
    }

    beforeEach(() => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          rol: 'organizador',
          capacidades,
          numeroEquiposEsperado: 3,
          configuracion: { formacion_equipos: 'manual' },
        }),
      )
    })

    it('sin equipos genera la propuesta directamente, sin mostrar la semilla', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
      vi.mocked(generarPropuesta).mockResolvedValue(propuesta(3, 3))
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Sugerir equipos' }))

      await waitFor(() => expect(generarPropuesta).toHaveBeenCalledWith('act-1'))
      expect(await screen.findByText('Sugerencia lista: 3 equipos.')).toBeInTheDocument()
      expect(screen.queryByText(/semilla/i)).not.toBeInTheDocument()
    })

    it('con equipos ya creados pide confirmar el reemplazo antes de regenerar', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')]), equipo('e2', 'Beta')]),
      )
      vi.mocked(generarPropuesta).mockResolvedValue(propuesta(3, 3))
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Sugerir otros' }))
      expect(generarPropuesta).not.toHaveBeenCalled()
      expect(screen.getByText('Reemplaza los 2 equipos actuales.')).toBeInTheDocument()
      await usuario.click(screen.getByRole('button', { name: 'Sí, reemplazar' }))

      await waitFor(() => expect(generarPropuesta).toHaveBeenCalledWith('act-1'))
    })

    it('muestra el mensaje del servidor si no se puede generar', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
      vi.mocked(generarPropuesta).mockRejectedValue(
        new ErrorEquipos(
          'No hay participantes activos entre quienes repartir una propuesta de equipos.',
        ),
      )
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Sugerir equipos' }))

      expect(await screen.findByText(/No hay participantes activos/)).toBeInTheDocument()
    })

    it('sin la capacidad no se ofrece, aunque la función esté en manual', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          capacidades: ['editar_equipo'],
          configuracion: { formacion_equipos: 'manual' },
        }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
      renderPantalla()

      await screen.findByText('Tú asignas los equipos')
      expect(screen.queryByRole('button', { name: /Generar/ })).not.toBeInTheDocument()
    })
  })

  describe('tamaño de los equipos', () => {
    const conLimites = (
      equipos: Equipo[],
      sinEquipo: ListaEquipos['sinEquipo'] = [],
    ): ListaEquipos => ({
      idMiMembresia: YO,
      limites: { minimo: 2, maximo: 3 },
      equipos,
      sinEquipo,
    })

    it('muestra cuántos caben, avisa de los que están bajo el mínimo y no ofrece unirse a uno lleno', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({ capacidades: ['elegir_equipo', 'editar_equipo'] }),
      )
      // Mínimo de 3, por encima del piso obligatorio de 2 (P-27 resuelta):
      // "Pareja" tiene 2, que ya cumple ese piso, así que lo que se avisa
      // aquí es el mínimo que fijó quien organiza, no el piso.
      vi.mocked(obtenerEquipos).mockResolvedValue({
        ...conLimites(
          [
            equipo('e1', 'Lleno', [
              persona('m1', 'Ana A'),
              persona('m2', 'Bea B'),
              persona('m3', 'Cai C'),
            ]),
            equipo('e2', 'Pareja', [persona('m4', 'Dan D'), persona('m5', 'Eli E')]),
          ],
          [{ idMembresia: YO, idUsuario: `u-${YO}`, nombre: 'Yo Mismo' }],
        ),
        limites: { minimo: 3, maximo: 3 },
      })
      renderPantalla()

      expect(await screen.findByText('3 de 3 integrantes')).toBeInTheDocument()
      expect(screen.getByText('2 de 3 integrantes')).toBeInTheDocument()
      expect(screen.getByText('Menos del mínimo de 3')).toBeInTheDocument()
      // El equipo lleno no ofrece "Unirme": la insignia "3 de 3 integrantes"
      // ya lo dice, un botón deshabilitado repitiéndolo sería ruido.
      expect(screen.getAllByRole('button', { name: 'Unirme' })).toHaveLength(1)
      expect(screen.getByRole('button', { name: 'Unirme' })).toBeEnabled()
    })

    it('un equipo que excede el máximo, porque se bajó después, se marca sin desarmarlo', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(actividad({ capacidades: [] }))
      vi.mocked(obtenerEquipos).mockResolvedValue({
        ...conLimites([
          equipo('e1', 'Grande', [
            persona('m1', 'A A'),
            persona('m2', 'B B'),
            persona('m3', 'C C'),
          ]),
        ]),
        limites: { minimo: null, maximo: 2 },
      })
      renderPantalla()

      expect(await screen.findByText('Por encima del máximo')).toBeInTheDocument()
      expect(screen.getByText('3 de 2 integrantes')).toBeInTheDocument()
    })

    it('muestra los límites como etiquetas junto al nombre de la formación', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(actividad({ capacidades: [] }))
      vi.mocked(obtenerEquipos).mockResolvedValue(conLimites([]))
      renderPantalla()

      expect(await screen.findByText('Máx. 3')).toBeInTheDocument()
      expect(screen.getByText('Mín. 2')).toBeInTheDocument()
    })

    it('al cerrar avisa de los equipos nuevos que hará falta crear y de los que están bajo el mínimo', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          rol: 'organizador',
          capacidades: [
            'formar_equipos',
            'asignar_integrantes',
            'cerrar_formacion',
            'elegir_equipo',
          ],
          configuracion: { formacion_equipos: 'manual' },
        }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(
        conLimites(
          [
            equipo('e1', 'Alfa', [
              persona('m1', 'A A'),
              persona('m2', 'B B'),
              persona('m3', 'C C'),
            ]),
            equipo('e2', 'Beta', [persona('m4', 'D D')]),
          ],
          [
            { idMembresia: 'm5', idUsuario: 'u-m5', nombre: 'E E' },
            { idMembresia: 'm6', idUsuario: 'u-m6', nombre: 'F F' },
            { idMembresia: 'm7', idUsuario: 'u-m7', nombre: 'G G' },
          ],
        ),
      )
      renderPantalla()

      // Caben 2 más en Beta; la tercera persona abre un equipo nuevo. Beta
      // tiene un solo integrante: por debajo del piso obligatorio de P-27
      // (no solo del mínimo de 2 que configuró quien organiza, que aquí
      // coincide), así que el aviso es el rojo y no el ámbar.
      expect(await screen.findByText('+1 equipo nuevo')).toBeInTheDocument()
      expect(screen.getByText('1 equipo con menos de 2')).toBeInTheDocument()
    })
  })

  describe('intercambiar personas', () => {
    const capacidades: AccionActividad[] = ['formar_equipos', 'asignar_integrantes']
    const dosEquipos = () =>
      lista([
        equipo('e1', 'Alfa', [persona('m1', 'Ana A'), persona('m2', 'Bea B')]),
        equipo('e2', 'Beta', [persona('m3', 'Cai C'), persona('m4', 'Dan D')]),
      ])

    beforeEach(() => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          rol: 'organizador',
          capacidades,
          configuracion: { formacion_equipos: 'manual' },
        }),
      )
    })

    it('elige dos personas de equipos distintos y las intercambia', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(dosEquipos())
      vi.mocked(intercambiarIntegrantes).mockResolvedValue(dosEquipos())
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Intercambiar' }))
      const panel = await screen.findByRole('dialog')
      const boton = within(panel).getByRole('button', { name: 'Intercambiar' })
      expect(boton).toBeDisabled()
      expect(within(panel).getByLabelText('Intercambiar con')).toBeDisabled()

      await usuario.selectOptions(within(panel).getByLabelText('Persona'), 'Ana A · Alfa')
      // Solo se ofrecen personas de otros equipos.
      const con = within(panel).getByLabelText('Intercambiar con')
      expect(within(con).queryByRole('option', { name: 'Bea B · Alfa' })).not.toBeInTheDocument()
      await usuario.selectOptions(con, 'Cai C · Beta')
      await usuario.click(boton)

      await waitFor(() => expect(intercambiarIntegrantes).toHaveBeenCalledWith('act-1', 'm1', 'm3'))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('si el servidor lo rechaza, muestra el error y deja el panel abierto', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(dosEquipos())
      vi.mocked(intercambiarIntegrantes).mockRejectedValue(
        new ErrorEquipos('Elige dos personas que estén en equipos distintos.'),
      )
      const usuario = userEvent.setup()
      renderPantalla()

      await usuario.click(await screen.findByRole('button', { name: 'Intercambiar' }))
      const panel = await screen.findByRole('dialog')
      await usuario.selectOptions(within(panel).getByLabelText('Persona'), 'Ana A · Alfa')
      await usuario.selectOptions(within(panel).getByLabelText('Intercambiar con'), 'Dan D · Beta')
      await usuario.click(within(panel).getByRole('button', { name: 'Intercambiar' }))

      expect(
        await within(panel).findByText('Elige dos personas que estén en equipos distintos.'),
      ).toBeInTheDocument()
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    it('no se ofrece si solo un equipo tiene gente', async () => {
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([equipo('e1', 'Alfa', [persona('m1', 'Ana A')]), equipo('e2', 'Beta')]),
      )
      renderPantalla()

      await screen.findByText('Asignación de personas')
      expect(screen.queryByRole('button', { name: 'Intercambiar' })).not.toBeInTheDocument()
    })
  })

  describe('listas largas de personas', () => {
    const muchas = Array.from({ length: 25 }, (_, n) => ({
      idMembresia: `m${n + 1}`,
      idUsuario: `u-m${n + 1}`,
      nombre: `Persona ${String(n + 1).padStart(2, '0')}`,
    }))

    it('la asignación pagina de 10 en 10 y conserva la página al cambiar a otra', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          rol: 'organizador',
          capacidades: ['formar_equipos', 'asignar_integrantes'],
          configuracion: { formacion_equipos: 'manual' },
        }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([equipo('e1', 'Alfa')], muchas))
      const usuario = userEvent.setup()
      renderPantalla()

      const asignacion = (await screen.findByText('Asignación de personas')).closest('div')
        ?.parentElement as HTMLElement
      expect(within(asignacion).getAllByRole('combobox')).toHaveLength(10)
      expect(within(asignacion).getByText('1–10 de 25')).toBeInTheDocument()
      expect(within(asignacion).getByLabelText('Equipo de Persona 10')).toBeInTheDocument()
      expect(within(asignacion).queryByLabelText('Equipo de Persona 11')).not.toBeInTheDocument()

      await usuario.click(within(asignacion).getByRole('button', { name: 'Siguiente' }))
      expect(within(asignacion).getByText('11–20 de 25')).toBeInTheDocument()
      expect(within(asignacion).getByLabelText('Equipo de Persona 11')).toBeInTheDocument()
    })

    it('quienes no tienen equipo también se paginan, y con pocas no aparece la paginación', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(actividad({ capacidades: [] }))
      vi.mocked(obtenerEquipos).mockResolvedValue(lista([equipo('e1', 'Alfa')], muchas))
      renderPantalla()

      expect(await screen.findByText('Sin equipo (25)')).toBeInTheDocument()
      expect(screen.getByText('1–10 de 25')).toBeInTheDocument()
      expect(screen.queryByText('Persona 11')).not.toBeInTheDocument()
    })

    it('con 10 o menos personas no se muestra la paginación', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(actividad({ capacidades: [] }))
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([equipo('e1', 'Alfa')], muchas.slice(0, 10)),
      )
      renderPantalla()

      await screen.findByText('Sin equipo (10)')
      expect(
        screen.queryByRole('navigation', { name: 'Personas sin equipo' }),
      ).not.toBeInTheDocument()
    })
  })

  describe('entrar al espacio de equipo', () => {
    // La tarjeta completa es el acceso (role="link" con aria-label propio),
    // no un botón aparte: se necesita una ruta real para comprobar que el
    // clic efectivamente navega, además de solo contar cuántas aparecen.
    function renderConRutaDeEquipo(id = 'act-1') {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      })
      return render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={[`/actividades/${id}/equipos`]}>
            <Routes>
              <Route
                path="/actividades/:id/equipos"
                element={<PantallaEquipos vista="equipos" />}
              />
              <Route path="/equipos/:idEquipo" element={<p>Espacio de equipo abierto</p>} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      )
    }

    it('un participante solo puede entrar a su propio equipo, con toda la tarjeta clicable', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({ capacidades: ['elegir_equipo', 'editar_equipo', 'usar_espacio_equipo'] }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([
          equipo('e1', 'Alfa', [persona(YO, 'Ana García')]),
          equipo('e2', 'Beta', [persona('m2', 'Luis Pérez')]),
        ]),
      )
      const usuario = userEvent.setup()
      renderConRutaDeEquipo()

      const tarjetas = await screen.findAllByRole('link', { name: /^Entrar a / })
      expect(tarjetas).toHaveLength(1)
      expect(tarjetas[0]).toHaveAccessibleName('Entrar a Alfa')

      await usuario.click(tarjetas[0])
      expect(await screen.findByText('Espacio de equipo abierto')).toBeInTheDocument()
    })

    it('quien organiza puede entrar a cualquier equipo, aunque no integre ninguno', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({ rol: 'organizador', capacidades: ['formar_equipos'] }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([
          equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')]),
          equipo('e2', 'Beta', [persona('m3', 'Eva Ruiz')]),
        ]),
      )
      renderConRutaDeEquipo()

      // Quien organiza consulta los equipos (observación de las coordinadoras).
      expect(await screen.findAllByRole('link', { name: /Consultar el espacio de/ })).toHaveLength(
        2,
      )
    })

    it('en desarrollo, quien organiza consulta los equipos y no se le ofrece unirse', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          rol: 'organizador',
          fase: 'desarrollo',
          capacidades: ['asignar_integrantes', 'editar_equipo'],
        }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')])]),
      )
      renderConRutaDeEquipo()

      expect(await screen.findByText(/Consultar/)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Unirme' })).not.toBeInTheDocument()
    })

    it('con bitácoras habilitadas, el nombre de un participante abre su bitácora', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          rol: 'organizador',
          fase: 'desarrollo',
          capacidades: [],
          configuracion: { formacion_equipos: 'autogestionado', bitacora_individual: 'guiada' },
        }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')])]),
      )
      renderConRutaDeEquipo()

      expect(await screen.findByRole('link', { name: 'Bitácora de Luis Pérez' })).toHaveAttribute(
        'href',
        '/equipos/e1/participantes/m2/bitacora',
      )
    })

    it('en Equipos no se edita nada: ni unirse, ni editar, ni asignar', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          rol: 'organizador',
          fase: 'desarrollo',
          capacidades: ['asignar_integrantes', 'editar_equipo'],
        }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')])]),
      )
      renderConRutaDeEquipo()

      expect(
        await screen.findByRole('link', { name: 'Consultar el espacio de Alfa' }),
      ).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Unirme' })).not.toBeInTheDocument()
    })

    it('en Conformación las tarjetas no llevan al espacio: ahí solo se arman y editan', async () => {
      vi.mocked(obtenerActividad).mockResolvedValue(
        actividad({
          rol: 'organizador',
          fase: 'desarrollo',
          capacidades: ['asignar_integrantes', 'editar_equipo'],
        }),
      )
      vi.mocked(obtenerEquipos).mockResolvedValue(
        lista([equipo('e1', 'Alfa', [persona('m2', 'Luis Pérez')])]),
      )
      renderPantalla()

      expect(await screen.findByRole('button', { name: 'Editar' })).toBeInTheDocument()
      expect(
        screen.queryByRole('link', { name: 'Consultar el espacio de Alfa' }),
      ).not.toBeInTheDocument()
    })
  })

  it('se ubica en su pestaña, con el nombre de la actividad arriba', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue(actividad({ capacidades: [] }))
    vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
    renderPantalla()

    // Para quien participa, en Inscripción la pestaña es Conformación de equipos.
    expect(await screen.findByRole('link', { name: 'Conformación de equipos' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('heading', { name: 'Club de robótica', level: 1 })).toBeInTheDocument()
  })

  it('en desarrollo, quien organiza ve Equipos en Supervisión y regresa a Creación por la línea de etapas', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue(
      actividad({ rol: 'organizador', fase: 'desarrollo', capacidades: [] }),
    )
    vi.mocked(obtenerEquipos).mockResolvedValue(lista([]))
    renderPantalla('act-1', 'equipos')

    expect(await screen.findByRole('link', { name: 'Equipos' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const etapas = screen.getByRole('navigation', { name: 'Etapas' })
    expect(within(etapas).getByRole('link', { name: /^Creación/ })).toHaveAttribute(
      'href',
      '/actividades/act-1/creacion/descripcion',
    )
    // Ya no hay un botón aparte para ajustar equipos.
    expect(screen.queryByRole('button', { name: 'Ajustar equipos' })).not.toBeInTheDocument()
  })

  it('muestra un aviso si no se pueden cargar los equipos', async () => {
    vi.mocked(obtenerActividad).mockResolvedValue(actividad({ capacidades: [] }))
    vi.mocked(obtenerEquipos).mockRejectedValue(new ErrorEquipos('No pudimos cargar los equipos.'))
    renderPantalla()

    expect(await screen.findByText('No pudimos cargar los equipos.')).toBeInTheDocument()
  })

  it('muestra un aviso si la actividad no existe o no se es miembro', async () => {
    vi.mocked(obtenerActividad).mockRejectedValue(new Error('no'))
    vi.mocked(obtenerEquipos).mockRejectedValue(new Error('no'))
    renderPantalla()

    expect(
      await screen.findByText('No encontramos esta actividad, o ya no formas parte de ella.'),
    ).toBeInTheDocument()
  })
})
