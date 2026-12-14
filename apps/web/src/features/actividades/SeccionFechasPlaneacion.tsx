import {
  diaEnCDMX,
  motivoCampoFechaBloqueado,
  sumarDiasCalendario,
  validarCambioDeFechas,
  type CampoFecha,
  type FechasActividad,
} from '@plataforma/shared'
import { useState, type ReactNode } from 'react'
import { AvisoAdvertencia, Card, Input } from '../../components/ui'
import { ErrorActividad } from './actividades.api'
import { formatearFecha } from './formato'
import { IndicadorCampo, MENSAJE_ERROR_GUARDADO, type EstadoCampo } from './IndicadorCampo'
import type { Actividad } from './tipos'
import { useEditarActividadMutation } from './useActividades'
import styles from './SeccionFechasPlaneacion.module.css'

type Campo = CampoFecha | 'numeroEquiposEsperado'

const TEXTO_FECHAS: Record<CampoFecha, { label: string; ayuda?: string }> = {
  fechaInicio: { label: 'Fecha de inicio' },
  fechaTermino: { label: 'Fecha de término' },
  fechaLimiteInscripcion: {
    label: 'Fecha límite de inscripción',
    ayuda:
      'Último día para unirse con la clave. Al terminar ese día, si ya hay participantes, pasa sola a la formación de equipos.',
  },
  plazoCierreDias: {
    label: 'Días para reconocer al cierre',
    ayuda: 'Días después del término en que los participantes se reconocen entre sí.',
  },
}

function fechasDe(actividad: Actividad): FechasActividad {
  return {
    fechaInicio: actividad.fechaInicio ?? '',
    fechaTermino: actividad.fechaTermino ?? '',
    fechaLimiteInscripcion: actividad.fechaLimiteInscripcion ?? '',
    plazoCierreDias: actividad.plazoCierreDias ?? 0,
  }
}

function valoresDe(actividad: Actividad): Record<Campo, string> {
  const fechas = fechasDe(actividad)
  return {
    ...fechas,
    plazoCierreDias: String(fechas.plazoCierreDias),
    numeroEquiposEsperado: String(actividad.numeroEquiposEsperado ?? ''),
  }
}

// Las fechas explicadas con los datos de la propia actividad: qué pasa cuándo.
function ResumenFechas({ fechas }: { fechas: FechasActividad }) {
  const { fechaInicio, fechaTermino, fechaLimiteInscripcion, plazoCierreDias } = fechas
  if (!fechaInicio || !fechaTermino || !fechaLimiteInscripcion) return null
  const tramos = [
    {
      etiqueta: 'Inscripción con la clave',
      valor: `hasta el ${formatearFecha(fechaLimiteInscripcion)}`,
    },
    {
      etiqueta: 'Trabajo en equipo',
      valor: `del ${formatearFecha(fechaInicio)} al ${formatearFecha(fechaTermino)}`,
    },
    {
      etiqueta: 'Reconocimientos',
      valor: `del ${formatearFecha(fechaTermino)} al ${formatearFecha(sumarDiasCalendario(fechaTermino, plazoCierreDias))}`,
    },
  ]
  return (
    <dl className={styles.resumen}>
      {tramos.map((tramo) => (
        <div key={tramo.etiqueta} className={styles.tramo}>
          <dt>{tramo.etiqueta}</dt>
          <dd>{tramo.valor}</dd>
        </div>
      ))}
    </dl>
  )
}

export interface SeccionFechasPlaneacionProps {
  actividad: Actividad
  /** El selector de quién da reconocimientos, que vive con la configuración
   * de funciones y se muestra aquí, junto a los días para reconocer. */
  reconocimientos: ReactNode
}

// Calendario y Equipos y cierre (propuesta del 21 nov): antes se capturaban
// al crear la actividad y ya no cambiaban; ahora nacen con valores por
// defecto y se ajustan aquí. Cada campo se guarda al salir de él, como el
// resto de Planeación. Mover el inicio o el término recalcula los
// calendarios que siguen como se generaron; los que no, se avisan.
export function SeccionFechasPlaneacion({
  actividad,
  reconocimientos,
}: SeccionFechasPlaneacionProps) {
  const editar = useEditarActividadMutation(actividad.id)
  // Solo lo que se está escribiendo o quedó con error; el resto se lee de la
  // actividad, que se refresca tras cada guardado.
  const [borradores, setBorradores] = useState<Partial<Record<Campo, string>>>({})
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({})
  const [estados, setEstados] = useState<Partial<Record<Campo, EstadoCampo>>>({})
  const [sinRecalcular, setSinRecalcular] = useState<string[]>([])

  const puedeAjustarFechas = actividad.capacidades?.includes('ajustar_fechas') ?? false
  const puedeCambiarEquipos = actividad.capacidades?.includes('configurar_funciones') ?? false
  const fase = actividad.fase

  const servidor = valoresDe(actividad)
  const valorDe = (campo: Campo) => borradores[campo] ?? servidor[campo]
  const escribir = (campo: Campo, valor: string) =>
    setBorradores((previo) => ({ ...previo, [campo]: valor }))
  const descartarBorrador = (campo: Campo) =>
    setBorradores((previo) => {
      const siguientes = { ...previo }
      delete siguientes[campo]
      return siguientes
    })

  async function guardar(campo: Campo) {
    const valor = valorDe(campo).trim()
    if (valor === servidor[campo]) {
      setErrores((previo) => ({ ...previo, [campo]: undefined }))
      descartarBorrador(campo)
      return
    }

    let cambio: Record<string, string | number>
    if (campo === 'numeroEquiposEsperado' || campo === 'plazoCierreDias') {
      const numero = Number(valor)
      if (!Number.isInteger(numero) || numero <= 0) {
        setErrores((previo) => ({ ...previo, [campo]: 'Debe ser un número entero mayor a cero.' }))
        return
      }
      cambio = { [campo]: numero }
    } else {
      if (!valor) {
        setErrores((previo) => ({ ...previo, [campo]: 'Elige una fecha.' }))
        return
      }
      cambio = { [campo]: valor }
    }

    if (campo !== 'numeroEquiposEsperado') {
      const anticipado = validarCambioDeFechas(
        fechasDe(actividad),
        cambio as Partial<FechasActividad>,
        fase,
        diaEnCDMX(new Date()),
      )
      if (anticipado[campo]) {
        setErrores((previo) => ({ ...previo, [campo]: anticipado[campo] }))
        return
      }
    }

    setErrores((previo) => ({ ...previo, [campo]: undefined }))
    setEstados((previo) => ({ ...previo, [campo]: { status: 'guardando' } }))
    try {
      const { calendariosSinRecalcular } = await editar.mutateAsync(cambio)
      descartarBorrador(campo)
      setEstados((previo) => ({ ...previo, [campo]: { status: 'guardado' } }))
      if (campo === 'fechaInicio' || campo === 'fechaTermino') {
        setSinRecalcular(calendariosSinRecalcular)
      }
    } catch (error) {
      const detalle = error instanceof ErrorActividad ? error.detallePorCampo?.[campo] : undefined
      if (detalle) {
        setEstados((previo) => ({ ...previo, [campo]: undefined }))
        setErrores((previo) => ({ ...previo, [campo]: detalle }))
      } else {
        setEstados((previo) => ({
          ...previo,
          [campo]: {
            status: 'error',
            mensaje: error instanceof ErrorActividad ? error.message : MENSAJE_ERROR_GUARDADO,
          },
        }))
      }
    }
  }

  const bloqueoDe = (campo: CampoFecha) =>
    puedeAjustarFechas
      ? motivoCampoFechaBloqueado(campo, fase, {
          actuales: fechasDe(actividad),
          hoy: diaEnCDMX(new Date()),
        })
      : null

  // Inicio y término van lado a lado: su ayuda y su motivo de bloqueo van
  // debajo del par y no encima de cada uno, para que los dos campos queden a
  // la misma altura.
  function campoFecha(campo: CampoFecha, tipo: 'date' | 'number', enPar = false) {
    const bloqueado = bloqueoDe(campo)
    const texto = TEXTO_FECHAS[campo]
    return (
      <div className={styles.campo}>
        <Input
          id={campo}
          label={texto.label}
          ayuda={enPar ? undefined : (bloqueado ?? texto.ayuda)}
          type={tipo}
          min={tipo === 'number' ? 1 : undefined}
          value={valorDe(campo)}
          onChange={(evento) => escribir(campo, evento.target.value)}
          onBlur={() => void guardar(campo)}
          error={errores[campo]}
          disabled={!puedeAjustarFechas || bloqueado !== null}
        />
        <IndicadorCampo estado={estados[campo]} />
      </div>
    )
  }

  return (
    <>
      <section aria-labelledby="titulo-calendario" className={styles.seccion}>
        <h2 id="titulo-calendario" className={styles.titulo}>
          Calendario
        </h2>
        <Card className={styles.tarjeta}>
          <div className={styles.par}>
            {campoFecha('fechaInicio', 'date', true)}
            {campoFecha('fechaTermino', 'date', true)}
          </div>
          <p className={styles.ayudaPar}>
            Las entregas y revisiones se reparten entre estas dos fechas.
            {bloqueoDe('fechaInicio')
              ? ` El inicio ya no se mueve: ${bloqueoDe('fechaInicio')?.toLowerCase()}`
              : ''}
            {bloqueoDe('fechaTermino')
              ? ` El término ya no se mueve: ${bloqueoDe('fechaTermino')?.toLowerCase()}`
              : ''}
          </p>
          {sinRecalcular.length > 0 ? (
            <AvisoAdvertencia
              mensaje={`Revisa el calendario de ${sinRecalcular.join(', ')}: se ajustó a mano o ya empezó, así que no se movió con las fechas.`}
            />
          ) : null}
          {campoFecha('fechaLimiteInscripcion', 'date')}
          <ResumenFechas fechas={fechasDe(actividad)} />
        </Card>
      </section>

      <section aria-labelledby="titulo-equipos-cierre" className={styles.seccion}>
        <h2 id="titulo-equipos-cierre" className={styles.titulo}>
          Equipos y cierre
        </h2>
        <Card className={styles.tarjeta}>
          <div className={styles.campo}>
            <Input
              id="numeroEquiposEsperado"
              label="Equipos esperados"
              ayuda={
                puedeCambiarEquipos
                  ? 'Cuántos equipos sugerirá Co3 al repartir a los participantes. Después puedes ajustarlos.'
                  : 'Los equipos ya están formados.'
              }
              type="number"
              min={1}
              value={valorDe('numeroEquiposEsperado')}
              onChange={(evento) => escribir('numeroEquiposEsperado', evento.target.value)}
              onBlur={() => void guardar('numeroEquiposEsperado')}
              error={errores.numeroEquiposEsperado}
              disabled={!puedeCambiarEquipos}
            />
            <IndicadorCampo estado={estados.numeroEquiposEsperado} />
          </div>
          {campoFecha('plazoCierreDias', 'number')}
          {reconocimientos}
        </Card>
      </section>
    </>
  )
}
