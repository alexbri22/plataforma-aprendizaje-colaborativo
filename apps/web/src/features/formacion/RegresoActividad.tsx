import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui'
import { useCursoEnActividad, useOrigenActividad } from './origenActividad'

/** "← Formación de «Taller»" y, si el curso se asignó ahí, si es requerido o
 * sugerido. Sin actividad de origen muestra `sinOrigen` (el regreso de
 * siempre). */
export function RegresoActividad({
  idCurso,
  className,
  sinOrigen,
}: {
  idCurso: string
  className?: string
  sinOrigen: ReactNode
}) {
  const { idActividad } = useOrigenActividad()
  const origen = useCursoEnActividad(idActividad, idCurso)
  if (!origen) return <>{sinOrigen}</>
  return (
    <p className={className}>
      <Link to={`/actividades/${origen.idActividad}/formacion`}>
        ← Formación de «{origen.nombre}»
      </Link>
      {origen.requerido !== null ? (
        <Badge variant={origen.requerido ? 'primary' : 'neutral'}>
          {origen.requerido ? 'Requerido en esta actividad' : 'Sugerido en esta actividad'}
        </Badge>
      ) : null}
    </p>
  )
}
