import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RitualReconocimiento, type IntegranteEquipo } from './RitualReconocimiento'

// Cinco compañeros y presupuesto de dos, que es lo que el servidor calcula
// para un equipo de seis (33 % sin contarse, redondeado hacia arriba).
const COMPANEROS: IntegranteEquipo[] = [
  { id: 'm-2', nombre: 'Andrea' },
  { id: 'm-3', nombre: 'Bruno' },
  { id: 'm-4', nombre: 'Camila' },
  { id: 'm-5', nombre: 'Diego' },
  { id: 'm-6', nombre: 'Elena' },
]

const CIERRE = new Date(2026, 10, 14)

function montar(onGuardar = vi.fn(), presupuesto: number | null = 2) {
  const usuario = userEvent.setup()
  render(
    <RitualReconocimiento
      companeros={COMPANEROS}
      presupuesto={presupuesto}
      fechaLimite={CIERRE}
      onGuardar={onGuardar}
    />,
  )
  return { usuario, onGuardar }
}

describe('RitualReconocimiento', () => {
  it('muestra el presupuesto que dicta el servidor', () => {
    montar()

    expect(screen.getByText('Puedes reconocer a 2 compañeros más, de 2')).toBeInTheDocument()
  })

  it('sin presupuesto no limita a cuánta gente se reconoce', async () => {
    // Quien organiza no compite por popularidad: su papel es compensar.
    const { usuario } = montar(vi.fn(), null)

    expect(screen.getByText('Reconoce a quien lo merezca')).toBeInTheDocument()
    for (const indice of [0, 1, 2, 3, 4]) {
      await usuario.click(screen.getAllByRole('button', { name: /^Reconocer a / })[indice])
      await usuario.click(screen.getByRole('checkbox', { name: /Liderazgo/ }))
      await usuario.click(screen.getByRole('button', { name: /^Confirmar/ }))
    }
    expect(screen.getAllByRole('button', { name: /^Quitar/ })).toHaveLength(5)
  })

  it('descuenta del presupuesto al reconocer y lo devuelve al quitar', async () => {
    const { usuario } = montar()

    await usuario.click(screen.getAllByRole('button', { name: /^Reconocer a / })[0])
    await usuario.click(screen.getByRole('checkbox', { name: /Liderazgo/ }))
    await usuario.click(screen.getByRole('button', { name: /^Confirmar/ }))

    expect(screen.getByText('Puedes reconocer a 1 compañero más, de 2')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: /^Quitar / }))
    expect(screen.getByText('Puedes reconocer a 2 compañeros más, de 2')).toBeInTheDocument()
  })

  it('impide elegir a más compañeros de los que el presupuesto permite', async () => {
    const { usuario } = montar()

    for (const indice of [0, 1]) {
      await usuario.click(screen.getAllByRole('button', { name: /^Reconocer a / })[indice])
      await usuario.click(screen.getByRole('checkbox', { name: /Liderazgo/ }))
      await usuario.click(screen.getByRole('button', { name: /^Confirmar/ }))
    }

    expect(screen.getByText('Ya elegiste a tus 2 compañeros')).toBeInTheDocument()
    // Los tres que quedan sin reconocer ya no son alcanzables.
    for (const boton of screen.getAllByRole('button', { name: /^Reconocer a / }).slice(2)) {
      expect(boton).toBeDisabled()
    }
  })

  it('no deja dar dos veces la misma insignia a la misma persona', async () => {
    const { usuario } = montar()

    await usuario.click(screen.getAllByRole('button', { name: /^Reconocer a / })[0])
    await usuario.click(screen.getByRole('checkbox', { name: /Liderazgo/ }))
    await usuario.click(screen.getByRole('button', { name: /^Confirmar/ }))

    await usuario.click(screen.getAllByRole('button', { name: /^Reconocer a / })[0])
    expect(screen.getByRole('checkbox', { name: /Liderazgo/ })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: /Compañerismo/ })).toBeEnabled()
  })

  it('permite varias insignias a la misma persona, cada una con su frase', async () => {
    const { usuario, onGuardar } = montar()

    await usuario.click(screen.getAllByRole('button', { name: /^Reconocer a / })[0])
    await usuario.click(screen.getByRole('checkbox', { name: /Liderazgo/ }))
    await usuario.click(screen.getByRole('checkbox', { name: /Ideas/ }))

    // Una frase por insignia: la de una categoría no describe a la otra.
    expect(screen.getByLabelText('Por qué — Liderazgo')).toBeInTheDocument()
    expect(screen.getByLabelText('Por qué — Ideas')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: /^Confirmar 2 insignias/ }))
    await usuario.click(screen.getByRole('button', { name: 'Guardar reconocimientos' }))

    const [enviados] = onGuardar.mock.calls[0] as [
      { categoria: string; integranteId: string; frase: string }[],
    ]
    expect(enviados.map((r) => r.categoria)).toEqual(['liderazgo', 'ideas'])
    expect(enviados.every((r) => r.integranteId === 'm-2')).toBe(true)
    expect(new Set(enviados.map((r) => r.frase)).size).toBe(2)
  })

  it('no limita cuántas insignias recibe una misma persona', async () => {
    const { usuario, onGuardar } = montar()

    // El presupuesto de dos es de personas, no de insignias: a la primera se le
    // pueden dar las seis sin gastar el turno de la segunda.
    await usuario.click(screen.getAllByRole('button', { name: /^Reconocer a / })[0])
    for (const casilla of screen.getAllByRole('checkbox')) {
      await usuario.click(casilla)
    }
    await usuario.click(screen.getByRole('button', { name: /^Confirmar 6 insignias/ }))

    expect(screen.getByText('Puedes reconocer a 1 compañero más, de 2')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Guardar reconocimientos' }))
    const [enviados] = onGuardar.mock.calls[0] as [{ integranteId: string }[]]
    expect(enviados).toHaveLength(6)
  })

  it('deja seguir agregando insignias a alguien ya reconocido, aun sin presupuesto', async () => {
    const { usuario } = montar()

    for (const indice of [0, 1]) {
      await usuario.click(screen.getAllByRole('button', { name: /^Reconocer a / })[indice])
      await usuario.click(screen.getByRole('checkbox', { name: /Liderazgo/ }))
      await usuario.click(screen.getByRole('button', { name: /^Confirmar/ }))
    }

    const botones = screen.getAllByRole('button', { name: /^Reconocer a / })
    // Las dos primeras personas ya son suyas: puede seguir sumándoles insignias.
    expect(botones[0]).toBeEnabled()
    expect(botones[1]).toBeEnabled()
    // La tercera exigiría un turno que ya no tiene.
    expect(botones[2]).toBeDisabled()
  })

  it('acompaña cada reconocimiento con una frase, prellenada por omisión', async () => {
    const { usuario, onGuardar } = montar()

    await usuario.click(screen.getAllByRole('button', { name: /^Reconocer a / })[0])
    await usuario.click(screen.getByRole('checkbox', { name: /Liderazgo/ }))
    await usuario.click(screen.getByRole('button', { name: /^Confirmar/ }))
    await usuario.click(screen.getByRole('button', { name: 'Guardar reconocimientos' }))

    expect(onGuardar).toHaveBeenCalledTimes(1)
    const [enviados] = onGuardar.mock.calls[0] as [{ frase: string; integranteId: string }[]]
    expect(enviados).toHaveLength(1)
    expect(enviados[0].integranteId).toBe('m-2')
    expect(enviados[0].frase).not.toBe('')
  })

  it('exige texto cuando se elige escribir la frase propia', async () => {
    const { usuario } = montar()

    await usuario.click(screen.getAllByRole('button', { name: /^Reconocer a / })[0])
    await usuario.click(screen.getByRole('checkbox', { name: /Liderazgo/ }))
    await usuario.selectOptions(screen.getByLabelText('Por qué — Liderazgo'), 'propia')

    expect(screen.getByRole('button', { name: /^Confirmar/ })).toBeDisabled()

    await usuario.type(screen.getByLabelText('Tu frase — Liderazgo'), 'Nos sacó del atasco')
    expect(screen.getByRole('button', { name: /^Confirmar/ })).toBeEnabled()
  })

  it('no permite guardar sin haber cambiado nada', () => {
    montar()

    expect(screen.getByRole('button', { name: 'Guardar reconocimientos' })).toBeDisabled()
  })

  it('deja guardar la lista vacía cuando se quita lo que ya estaba guardado', async () => {
    // Guardar reemplaza la lista entera: si quitar el último reconocimiento no
    // se pudiera guardar, las filas viejas se quedarían en el servidor.
    const onGuardar = vi.fn()
    const usuario = userEvent.setup()
    render(
      <RitualReconocimiento
        companeros={COMPANEROS}
        presupuesto={2}
        fechaLimite={CIERRE}
        onGuardar={onGuardar}
        reconocimientosIniciales={[
          { integranteId: 'm-2', categoria: 'liderazgo', frase: 'Nos destrabó' },
        ]}
      />,
    )
    const boton = screen.getByRole('button', { name: 'Guardar reconocimientos' })
    expect(boton).toBeDisabled()

    await usuario.click(screen.getByRole('button', { name: /^Quitar / }))

    expect(boton).toBeEnabled()
    await usuario.click(boton)
    expect(onGuardar).toHaveBeenCalledWith([])
  })

  it('dice desde cuándo se aplican y hasta cuándo se pueden cambiar', () => {
    // "Guardar" sin fecha no promete nada: el valor del cambio está en decir
    // que todavía se puede volver.
    montar()

    expect(screen.getByText(/Se aplican el 14 de noviembre/)).toBeInTheDocument()
  })

  it('nombra a la persona en cada control, no solo en el texto visible', async () => {
    // Cinco botones "Reconocer" indistinguibles al navegar por controles no
    // dicen a quién afectan; lo mismo cada "Quitar" cuando hay varios.
    const { usuario } = montar()

    expect(screen.getByRole('button', { name: 'Reconocer a Andrea' })).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Reconocer a Andrea' }))
    await usuario.click(screen.getByRole('checkbox', { name: /Liderazgo/ }))
    await usuario.click(screen.getByRole('button', { name: /^Confirmar/ }))

    expect(screen.getByRole('button', { name: 'Quitar Liderazgo de Andrea' })).toBeInTheDocument()
  })

  it('devuelve el foco al disparador tras confirmar', async () => {
    const { usuario } = montar()

    const disparador = screen.getByRole('button', { name: 'Reconocer a Andrea' })
    await usuario.click(disparador)
    await usuario.click(screen.getByRole('checkbox', { name: /Liderazgo/ }))
    await usuario.click(screen.getByRole('button', { name: /^Confirmar/ }))

    // Sin esto el panel se desmonta con el foco dentro y cae al body.
    expect(screen.getByRole('button', { name: 'Reconocer a Andrea' })).toHaveFocus()
  })

  it('parte de los reconocimientos ya guardados', () => {
    // El botón promete que se puede volver y cambiarlos hasta el cierre: si el
    // componente arrancara vacío, el borrador se vería perdido al recargar.
    render(
      <RitualReconocimiento
        companeros={COMPANEROS}
        presupuesto={2}
        fechaLimite={CIERRE}
        onGuardar={vi.fn()}
        reconocimientosIniciales={[
          { integranteId: 'm-2', categoria: 'liderazgo', frase: 'Nos destrabó' },
        ]}
      />,
    )

    expect(screen.getByText('“Nos destrabó”')).toBeInTheDocument()
    expect(screen.getByText('Puedes reconocer a 1 compañero más, de 2')).toBeInTheDocument()
  })

  it('avisa desde el principio que el reconocimiento llega sin autoría', () => {
    // El anonimato entre pares cambia lo que la gente se atreve a escribir, así
    // que decirlo después de enviar llegaría tarde.
    montar()

    expect(screen.getByText(/no quién se la dio/i)).toBeInTheDocument()
  })

  it('para quien organiza, agrupa a los participantes por equipo', () => {
    render(
      <RitualReconocimiento
        companeros={[
          { id: 'm1', nombre: 'Lucía Torres', equipo: 'Alfa' },
          { id: 'm2', nombre: 'Mateo Rivas', equipo: 'Beta' },
          { id: 'm3', nombre: 'Sofía Peña', equipo: 'Alfa' },
        ]}
        presupuesto={null}
        fechaLimite={new Date(2026, 4, 20)}
        onGuardar={vi.fn()}
      />,
    )

    const alfa = screen.getByRole('heading', { name: 'Alfa' }).closest('section') as HTMLElement
    expect(within(alfa).getByText('Lucía Torres')).toBeInTheDocument()
    expect(within(alfa).getByText('Sofía Peña')).toBeInTheDocument()
    expect(within(alfa).queryByText('Mateo Rivas')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Beta' })).toBeInTheDocument()
  })

  it('para quien participa, su equipo va sin título', () => {
    montar()
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument()
  })
})
