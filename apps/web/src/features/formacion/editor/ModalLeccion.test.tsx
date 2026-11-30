import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ErrorFormacion, type LeccionAdmin } from '../formacion.api'
import { ModalLeccion } from './ModalLeccion'

// El editor de preguntas de una autoevaluación (incremento 7).
describe('ModalLeccion: autoevaluación', () => {
  it('arma las preguntas y las manda con la lección', async () => {
    const user = userEvent.setup()
    const onGuardar = vi.fn().mockResolvedValue(undefined)
    render(<ModalLeccion leccion={null} onGuardar={onGuardar} onCerrar={vi.fn()} />)

    await user.selectOptions(screen.getByLabelText('Tipo de lección'), 'autoevaluacion')
    await user.type(screen.getByLabelText('Título'), 'Comprueba lo aprendido')
    await user.type(screen.getByLabelText('Duración en minutos'), '5')

    const pregunta = screen.getByRole('group', { name: 'Pregunta 1' })
    await user.type(within(pregunta).getByLabelText('Pregunta'), '¿Qué hace observable un acuerdo?')
    await user.type(within(pregunta).getByLabelText('Opción 1'), 'Que todos opinen')
    await user.type(
      within(pregunta).getByLabelText('Retroalimentación de la opción 1'),
      'Ayuda, pero no basta.',
    )
    await user.type(within(pregunta).getByLabelText('Opción 2'), 'Quién, qué y cuándo')
    // La primera viene marcada; se cambia a la segunda.
    await user.click(within(pregunta).getByLabelText('Correcta: opción 2'))

    await user.click(within(pregunta).getByRole('button', { name: 'Agregar opción' }))
    expect(within(pregunta).getByLabelText('Opción 3')).toBeInTheDocument()
    await user.click(
      within(pregunta).getByRole('button', { name: 'Quitar la opción 3 de la pregunta 1' }),
    )

    await user.click(screen.getByRole('button', { name: /Agregar lección|Guardar/ }))
    expect(onGuardar).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'autoevaluacion',
        titulo: 'Comprueba lo aprendido',
        duracionMin: 5,
        cuestionario: {
          minimoAprobatorio: 70,
          preguntas: [
            {
              enunciado: '¿Qué hace observable un acuerdo?',
              opciones: [
                {
                  texto: 'Que todos opinen',
                  correcta: false,
                  retroalimentacion: 'Ayuda, pero no basta.',
                },
                { texto: 'Quién, qué y cuándo', correcta: true, retroalimentacion: '' },
              ],
            },
          ],
        },
      }),
    )
  })

  it('otros tipos no mandan preguntas', async () => {
    const user = userEvent.setup()
    const onGuardar = vi.fn().mockResolvedValue(undefined)
    render(<ModalLeccion leccion={null} onGuardar={onGuardar} onCerrar={vi.fn()} />)

    expect(screen.queryByRole('group', { name: 'Pregunta 1' })).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Título'), 'Lectura')
    await user.click(screen.getByRole('button', { name: /Agregar lección|Guardar/ }))
    expect(onGuardar).toHaveBeenCalledWith(expect.objectContaining({ cuestionario: null }))
  })

  it('muestra cada error del servidor junto a su pregunta, no arriba', async () => {
    const user = userEvent.setup()
    const leccion: LeccionAdmin = {
      idLeccion: 'l1',
      orden: 0,
      titulo: 'Comprueba lo aprendido',
      tipo: 'autoevaluacion',
      contenido: '',
      obligatoria: true,
      duracionMin: 5,
      duracionEfectivaMin: 5,
      recurso: null,
      cuestionario: {
        minimoAprobatorio: 70,
        preguntas: [
          {
            enunciado: '',
            opciones: [
              { texto: 'A', correcta: true, retroalimentacion: '' },
              { texto: 'B', correcta: false, retroalimentacion: '' },
            ],
          },
        ],
      },
    }
    const onGuardar = vi.fn().mockRejectedValue(
      new ErrorFormacion('Revisa los datos.', 400, {
        'cuestionario.preguntas.0': 'Escribe la pregunta.',
      }),
    )
    render(<ModalLeccion leccion={leccion} onGuardar={onGuardar} onCerrar={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: /Guardar/ }))
    const pregunta = screen.getByRole('group', { name: 'Pregunta 1' })
    expect(await within(pregunta).findByText('Escribe la pregunta.')).toBeInTheDocument()
    // Solo junto a la pregunta: no se repite en el aviso de arriba.
    expect(screen.getAllByText('Escribe la pregunta.')).toHaveLength(1)
  })

  it('lleva la vista y el foco al primer campo con error', async () => {
    const user = userEvent.setup()
    const desplazar = vi.fn()
    Element.prototype.scrollIntoView = desplazar
    const onGuardar = vi
      .fn()
      .mockRejectedValueOnce(
        new ErrorFormacion('Revisa los datos.', 400, {
          titulo: 'Escribe un título.',
          contenido: 'Escribe el contenido.',
        }),
      )
      .mockRejectedValueOnce(
        new ErrorFormacion('Revisa los datos.', 400, { contenido: 'Escribe el contenido.' }),
      )
    render(<ModalLeccion leccion={null} onGuardar={onGuardar} onCerrar={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: /Agregar lección|Guardar/ }))

    const titulo = screen.getByLabelText('Título')
    await vi.waitFor(() => expect(titulo).toHaveFocus())
    expect(desplazar.mock.contexts.at(-1)).toBe(titulo)

    // Un segundo intento con otro error lleva a ese otro campo.
    await user.type(titulo, 'Acuerdos')
    await user.click(screen.getByRole('button', { name: /Agregar lección|Guardar/ }))
    await vi.waitFor(() =>
      expect(screen.getByRole('textbox', { name: /Contenido|Texto/ })).toHaveFocus(),
    )
  })
})
