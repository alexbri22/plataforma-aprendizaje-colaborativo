import {
  TAMANO_MINIMO_EQUIPO,
  type AccionActividad,
  type Equipo,
  type LimitesEquipo,
  type RolIntegrante,
} from '@plataforma/shared'
import { Link } from 'react-router-dom'
import { EnlacePerfil } from '../../components/EnlacePerfil'
import { Badge, Button, Card } from '../../components/ui'
import styles from './TarjetaEquipo.module.css'

interface TarjetaEquipoProps {
  equipo: Equipo
  idMiMembresia: string
  miRol: RolIntegrante
  capacidades: readonly AccionActividad[]
  limites: LimitesEquipo
  enFormacion: boolean
  /** Con la bitácora individual habilitada, quien organiza abre la de cada
   * participante desde su nombre. */
  bitacorasHabilitadas: boolean
  ocupado: boolean
  /** Equipos enlaza al espacio de cada equipo; Conformación de equipos no:
   * ahí solo se arman y se editan. */
  conEspacio?: boolean
  onUnirme: (idEquipo: string) => void
  onSalir: (idEquipo: string) => void
  onEditar: (equipo: Equipo) => void
}

const ETIQUETA_ROL: Record<RolIntegrante, string | null> = {
  organizador: 'Organiza',
  'co-organizador': 'Co-organiza',
  participante: null,
}

// Un equipo con sus integrantes y las acciones que el actor tiene sobre él.
// Cada acción aparece solo si su nombre está en las capacidades que calculó el
// servidor (nucleo §4.3); que un participante edite únicamente su propio
// equipo depende de datos (a qué equipo pertenece) y también lo vuelve a
// verificar el servidor.
export function TarjetaEquipo({
  equipo,
  idMiMembresia,
  miRol,
  capacidades,
  limites,
  enFormacion,
  bitacorasHabilitadas,
  ocupado,
  conEspacio = true,
  onUnirme,
  onSalir,
  onEditar,
}: TarjetaEquipoProps) {
  const puede = (accion: AccionActividad) => capacidades.includes(accion)

  const soyIntegrante = equipo.integrantes.some((i) => i.idMembresia === idMiMembresia)
  const organiza = miRol !== 'participante'
  const puedeMoverme = puede('elegir_equipo') || puede('asignar_integrantes')

  const cantidad = equipo.integrantes.length
  // El máximo lo impone el servidor a todos; aquí solo se explica por qué no se
  // puede unir nadie más. Un equipo que ya lo excede (se bajó el máximo después
  // de formarse) cuenta como lleno y no se desarma. Es una violación real del
  // límite (bloqueo: nadie más entra), no un aviso — por eso se distingue en
  // rojo y no en ámbar.
  const lleno = limites.maximo !== null && cantidad >= limites.maximo
  const excede = limites.maximo !== null && cantidad > limites.maximo
  // Por debajo de TAMANO_MINIMO_EQUIPO (P-27 resuelta), cerrar la formación
  // está bloqueado — mismo rojo que excede. El mínimo que fija quien organiza,
  // si pone uno más alto, solo advierte (ámbar): no impide cerrar.
  const bajoMinimoObligatorio = cantidad < TAMANO_MINIMO_EQUIPO
  const bajoMinimoConfigurado =
    !bajoMinimoObligatorio && limites.minimo !== null && cantidad < limites.minimo

  // Lleno no se muestra como botón deshabilitado "Equipo lleno": la insignia
  // de "X de Y integrantes" de arriba ya lo dice, y repetirlo como acción sin
  // acción es ruido. Durante la formación autogestionada, cada persona
  // también puede retirarse de su propio equipo (antes solo quien organiza o
  // co-organiza podía "salir" de un equipo del que era integrante).
  // Quien organiza puede integrar un equipo, pero en desarrollo lo que hace
  // con los equipos es consultarlos (observación de las coordinadoras): ahí
  // "Unirme" competía con "Consultar". Solo se le ofrece en formación.
  const puedeMovermeAqui = puedeMoverme && (!organiza || enFormacion)
  const mostrarUnirme = !soyIntegrante && puedeMovermeAqui && !lleno
  const mostrarSalir = soyIntegrante && puedeMovermeAqui
  const mostrarEditar = puede('editar_equipo') && (miRol !== 'participante' || soyIntegrante)
  // Espacio de equipo (nucleo §9.1, general §7.3): un participante solo entra
  // al suyo; quien organiza o co-organiza entra a cualquiera, a revisarlo.
  const mostrarEspacio = conEspacio && (miRol !== 'participante' || soyIntegrante)
  // "Consultar →" solo para quien organiza: quien participa ya llega a su
  // equipo por las pestañas Proyecto y Proceso (la tarjeta sigue llevando).
  const mostrarConsultar = mostrarEspacio && organiza

  return (
    <Card
      className={[styles.tarjeta, mostrarEspacio ? styles.tarjetaClicable : null]
        .filter(Boolean)
        .join(' ')}
    >
      {mostrarEspacio ? (
        // Enlace superpuesto ("stretched link") y no la tarjeta entera con
        // role="link": la tarjeta contiene botones reales (Unirme, Salir,
        // Editar), y un control con role="link" no puede contener otros
        // controles enfocables sin romper la semántica de accesibilidad ni
        // confundir la navegación por teclado/lector de pantalla. Este
        // enlace es hermano del resto del contenido, no su contenedor:
        // cubre toda la tarjeta (position: absolute, TarjetaEquipo.module.css)
        // y los botones, que vienen después en el documento, se elevan por
        // encima (z-index) para seguir siendo clicables por su cuenta — sin
        // necesitar detener la propagación del clic.
        <Link
          to={`/equipos/${equipo.id}`}
          className={styles.enlaceSuperpuesto}
          aria-label={
            organiza ? `Consultar el espacio de ${equipo.nombre}` : `Entrar a ${equipo.nombre}`
          }
        />
      ) : null}
      <div className={styles.encabezado}>
        <h2 className={styles.nombre}>{equipo.nombre}</h2>
        <Badge variant="neutral">
          {cantidad === 0
            ? 'Sin integrantes'
            : limites.maximo !== null
              ? `${cantidad} de ${limites.maximo} integrantes`
              : `${cantidad} ${cantidad === 1 ? 'integrante' : 'integrantes'}`}
        </Badge>
      </div>

      {excede || bajoMinimoObligatorio || bajoMinimoConfigurado ? (
        <div className={styles.avisos}>
          {excede ? <Badge variant="danger">Por encima del máximo</Badge> : null}
          {bajoMinimoObligatorio ? (
            <Badge variant="danger">
              {cantidad === 1
                ? 'Un solo integrante'
                : `Menos de ${TAMANO_MINIMO_EQUIPO} integrantes`}
            </Badge>
          ) : null}
          {bajoMinimoConfigurado ? (
            <Badge variant="warning">Menos del mínimo de {limites.minimo}</Badge>
          ) : null}
        </div>
      ) : null}

      {equipo.descripcionActividad || equipo.formaDeTrabajo ? (
        <dl className={styles.textos}>
          {equipo.descripcionActividad ? (
            <div>
              <dt className={styles.etiqueta}>Qué va a hacer</dt>
              <dd className={styles.valor}>{equipo.descripcionActividad}</dd>
            </div>
          ) : null}
          {equipo.formaDeTrabajo ? (
            <div>
              <dt className={styles.etiqueta}>Cómo van a trabajar</dt>
              <dd className={styles.valor}>{equipo.formaDeTrabajo}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {equipo.integrantes.length > 0 ? (
        <ul className={styles.integrantes} aria-label={`Integrantes de ${equipo.nombre}`}>
          {equipo.integrantes.map((integrante) => (
            <li key={integrante.idMembresia} className={styles.integrante}>
              <span>
                {/* Quien organiza va al proceso de cada participante (hoy, su
                    bitácora; cuando exista, su proceso colaborativo). Los
                    demás, al perfil. */}
                {organiza && bitacorasHabilitadas && integrante.rol === 'participante' ? (
                  <Link
                    to={`/equipos/${equipo.id}/participantes/${integrante.idMembresia}/bitacora`}
                    className={styles.enlaceNombre}
                    aria-label={`Bitácora de ${integrante.nombre}`}
                    title="Ver su bitácora"
                  >
                    {integrante.nombre}
                  </Link>
                ) : (
                  <EnlacePerfil idUsuario={integrante.idUsuario}>{integrante.nombre}</EnlacePerfil>
                )}
                {integrante.idMembresia === idMiMembresia ? ' (tú)' : ''}
              </span>
              {ETIQUETA_ROL[integrante.rol] ? (
                <Badge variant="neutral">{ETIQUETA_ROL[integrante.rol]}</Badge>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {mostrarUnirme || mostrarSalir || mostrarEditar || mostrarConsultar ? (
        <div className={styles.pie}>
          {mostrarUnirme || mostrarSalir || mostrarEditar ? (
            <div className={styles.acciones}>
              {mostrarUnirme ? (
                <Button size="sm" disabled={ocupado} onClick={() => onUnirme(equipo.id)}>
                  Unirme
                </Button>
              ) : null}
              {mostrarSalir ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={ocupado}
                  onClick={() => onSalir(equipo.id)}
                >
                  Salir del equipo
                </Button>
              ) : null}
              {mostrarEditar ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={ocupado}
                  onClick={() => onEditar(equipo)}
                >
                  Editar
                </Button>
              ) : null}
            </div>
          ) : null}
          {/* La tarjeta entera ya es el enlace (arriba); esto solo lo hace
              visible, para que nadie tenga que adivinar que se puede entrar.
              aria-hidden: el enlace ya lleva el mismo nombre accesible. */}
          {mostrarConsultar ? (
            <span className={styles.entrar} aria-hidden="true">
              Consultar →
            </span>
          ) : null}
        </div>
      ) : null}
    </Card>
  )
}
