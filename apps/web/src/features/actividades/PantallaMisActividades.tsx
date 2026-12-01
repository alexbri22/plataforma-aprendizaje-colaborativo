import { useMemo, useState, type ReactNode } from 'react'
import { AppShell, type SeccionApp } from '../../components/AppShell'
import { Button, IconoCargando, Input } from '../../components/ui'
import { filtrarPorConsulta, INFO_CONSULTA, type ConsultaActividades } from './consultas'
import { ORDEN_ETAPAS, etapaActual, etiquetaDeTarjeta } from './etapas'
import { TarjetaActividad } from './TarjetaActividad'
import type { Actividad } from './tipos'
import { leerUltimaSubetapa } from './ultimaSubetapa'
import { useActividades } from './useActividades'
import styles from './PantallaMisActividades.module.css'

export interface PantallaMisActividadesProps {
  consulta: ConsultaActividades
}

const CREAR = <Button to="/actividades/nueva">Crear actividad</Button>
const UNIRSE = <Button to="/actividades/unirse">Unirse con clave</Button>

// Cada consulta tiene a lo más una acción: crear vive en Creación y unirse
// en Participación. En "todas" el botón de crear solo aparece si
// no hay ninguna actividad, junto al mensaje de vacío.
const CONFIG_CONSULTA: Record<
  ConsultaActividades,
  { accion?: ReactNode; accionVacio?: ReactNode; textoVacio: string }
> = {
  todas: { accionVacio: CREAR, textoVacio: 'Todavía no tienes actividades.' },
  creacion: { accion: CREAR, textoVacio: 'No tienes actividades en creación.' },
  supervision: { textoVacio: 'No tienes actividades en desarrollo.' },
  cierre: { textoVacio: 'No tienes actividades en cierre.' },
  participacion: { accion: UNIRSE, textoVacio: 'Todavía no participas en ninguna actividad.' },
  archivadas: { textoVacio: 'No tienes actividades archivadas.' },
}

const SECCION_POR_CONSULTA: Record<ConsultaActividades, SeccionApp> = {
  todas: 'actividades-todas',
  creacion: 'actividades-creacion',
  supervision: 'actividades-supervision',
  cierre: 'actividades-cierre',
  participacion: 'actividades-participacion',
  archivadas: 'actividades-archivadas',
}

// Las tarjetas van agrupadas por etapa y, dentro de cada una, por pestaña,
// en el mismo orden que las pestañas (Descripción, Planeación, Inscripción,
// Creación de equipos...): así no parecen puestas al azar. Archivadas y las
// que no tienen pestaña van al final; dentro de un grupo, el orden de la API.
function ordenarPorSubetapa(actividades: Actividad[]): Actividad[] {
  const clave = (actividad: Actividad) => {
    const etiqueta = etiquetaDeTarjeta(actividad, leerUltimaSubetapa(actividad.id))
    if (!etiqueta) return [ORDEN_ETAPAS.length, 0]
    return [ORDEN_ETAPAS.indexOf(etapaActual(actividad)), etiqueta.indice]
  }
  return actividades
    .map((actividad, posicion) => ({ actividad, posicion, orden: clave(actividad) }))
    .sort((a, b) => a.orden[0] - b.orden[0] || a.orden[1] - b.orden[1] || a.posicion - b.posicion)
    .map(({ actividad }) => actividad)
}

// Minúsculas y sin acentos, para que "genetica" encuentre "Debate de genética".
function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es')
}

export function PantallaMisActividades({ consulta }: PantallaMisActividadesProps) {
  const [busqueda, setBusqueda] = useState('')

  const config = CONFIG_CONSULTA[consulta]
  const titulo = INFO_CONSULTA[consulta].titulo
  const seccionActiva = SECCION_POR_CONSULTA[consulta]

  const actividadesQuery = useActividades()
  const actividadesConsulta = useMemo(
    () => filtrarPorConsulta(actividadesQuery.data ?? [], consulta),
    [actividadesQuery.data, consulta],
  )

  // Estados de pantalla (docs/diseno-desarrollo-nucleo.md §4.5): carga,
  // error, vacío y el normal. "Sin acceso" no aplica: la ruta ya exige
  // sesión (RutaProtegida) y esta pantalla no depende de membresía.
  if (actividadesQuery.isPending) {
    return (
      <AppShell seccionActiva={seccionActiva} titulo={titulo} acciones={config.accion}>
        <div className={styles.cargando} role="status" aria-label="Cargando tus actividades">
          <IconoCargando size={24} />
        </div>
      </AppShell>
    )
  }

  if (actividadesQuery.isError) {
    return (
      <AppShell seccionActiva={seccionActiva} titulo={titulo} acciones={config.accion}>
        <p className={styles.textoVacioTab}>
          No pudimos cargar tus actividades. Intenta recargar la página.
        </p>
      </AppShell>
    )
  }

  if (actividadesConsulta.length === 0) {
    return (
      <AppShell seccionActiva={seccionActiva} titulo={titulo} acciones={config.accion}>
        <div className={styles.vacioInicial}>
          <p className={styles.texto}>{config.textoVacio}</p>
          {config.accionVacio ? (
            <div className={styles.accionesVacio}>{config.accionVacio}</div>
          ) : null}
        </div>
      </AppShell>
    )
  }

  const termino = normalizarTexto(busqueda.trim())
  const actividadesVisibles = ordenarPorSubetapa(
    actividadesConsulta.filter(
      (actividad) =>
        termino === '' ||
        normalizarTexto(
          `${actividad.nombre} ${actividad.claveIngreso ?? ''} ${actividad.nombreOrganizador}`,
        ).includes(termino),
    ),
  )

  return (
    <AppShell seccionActiva={seccionActiva} titulo={titulo} acciones={config.accion}>
      <div className={styles.contenido}>
        <div className={styles.barraFiltros}>
          <div className={styles.busqueda}>
            <Input
              label="Buscar actividades"
              type="search"
              placeholder="Nombre, clave u organizador"
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
            />
          </div>
        </div>

        {actividadesVisibles.length === 0 ? (
          <div className={styles.sinResultados}>
            <p className={styles.textoVacioTab}>Ninguna actividad coincide con tu búsqueda.</p>
            <Button variant="secondary" size="sm" onClick={() => setBusqueda('')}>
              Limpiar búsqueda
            </Button>
          </div>
        ) : (
          <div className={styles.grid}>
            {actividadesVisibles.map((actividad) => (
              <TarjetaActividad
                key={actividad.id}
                actividad={actividad}
                etiqueta={
                  consulta === 'archivadas'
                    ? 'rol'
                    : consulta === 'todas'
                      ? 'etapaYSubetapa'
                      : 'subetapa'
                }
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  )
}
