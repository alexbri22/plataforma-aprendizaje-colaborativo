import { Link } from 'react-router-dom'
import { Card } from '../../components/ui'
import { IconoFlecha } from './iconos'
import { requeridosPendientes, useFormacionDeActividad } from './useFormacionActividad'
import styles from './AvisoFormacionActividad.module.css'

/*
 * Aviso de Formación en Descripción (INT-01). Actividades solo lo
 * inserta; el dato es de Formación, como las constancias en el perfil.
 *
 * - Quien participa y tiene cursos requeridos sin terminar: cuántos y a dónde
 *   ir. Ninguno bloquea nada, así que se dice que puede empezar ya: quien se
 *   acaba de unir espera a que cierre la inscripción y es buen momento.
 * - Quien puede configurar y todavía no asigna nada: que existe la opción.
 * En cualquier otro caso no ocupa lugar.
 */
export function AvisoFormacionActividad({ idActividad }: { idActividad: string }) {
  const { data } = useFormacionDeActividad(idActividad)
  if (!data) return null
  // Quien participa la ve en su pestaña de Desarrollo; quien organiza, en
  // Planeación (PantallaFormacionActividad).
  const ruta =
    data.vista === 'organiza'
      ? `/actividades/${idActividad}/creacion/planeacion#formacion`
      : `/actividades/${idActividad}/formacion`

  const pendientes = requeridosPendientes(data)
  if (data.vista === 'participa' && pendientes > 0) {
    return (
      <Card className={styles.aviso}>
        <p className={styles.texto}>
          Quien organiza te pide{' '}
          <strong>
            {pendientes} {pendientes === 1 ? 'curso' : 'cursos'}
          </strong>{' '}
          para esta actividad. No bloquea{pendientes === 1 ? '' : 'n'} nada: puedes empezar desde
          ahora.
        </p>
        <Link to={ruta} className={styles.enlace}>
          Ver tu formación <IconoFlecha className={styles.flecha} />
        </Link>
      </Card>
    )
  }

  if (data.vista === 'organiza' && data.puedeConfigurar && data.asignaciones.length === 0) {
    return (
      <Card className={styles.aviso}>
        <p className={styles.texto}>
          Puedes asignar cursos del Centro de formación a todo el grupo o a una persona, para que
          lleguen con lo básico.
        </p>
        <Link to={ruta} className={styles.enlace}>
          Asignar cursos <IconoFlecha className={styles.flecha} />
        </Link>
      </Card>
    )
  }

  return null
}
