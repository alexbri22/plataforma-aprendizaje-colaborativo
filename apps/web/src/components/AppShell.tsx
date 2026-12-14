import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type UIEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { IconoCerrar, IconoMenu } from './navegacion/IconosMenu'
import { useMenuMovil } from './navegacion/useMenuMovil'
import { useCerrarSesionEnServidor, useOlvidarSesion, useSesion } from '../features/cuentas'
import { BotonAyuda, GuiaInicio, useGuiaInicio, type PistaDePantalla } from '../features/ayuda'
import { INFO_CONSULTA, ORDEN_CONSULTAS } from '../features/actividades/consultas'
import {
  guardarEquipoSupervisado,
  guardarUltimaSubetapa,
} from '../features/actividades/ultimaSubetapa'
import { PanelHistorial } from '../features/historial'
import { GrupoNav } from './GrupoNav'
import { useMarcasNav } from './marcasNav'
import type { ContextoNav, DestinoVolver, NavActividad } from './navegacion/construirNavActividad'
import { useNavActividad } from './navegacion/useNavActividad'
import { Avatar, Button, IndicadorEtapas, PestanasNav, Select } from './ui'
import styles from './AppShell.module.css'

// 'actividades' es el valor genérico para las pantallas dentro de una
// actividad puntual (resumen, configuración, equipos...): no pertenecen a
// ninguna consulta, así que el grupo se muestra abierto/activo pero sin
// marcar ninguna. 'actividades-todas' es la lista completa (la etiqueta del
// grupo).
export type SeccionApp =
  | 'actividades'
  | 'actividades-todas'
  | 'actividades-creacion'
  | 'actividades-supervision'
  | 'actividades-cierre'
  | 'actividades-participacion'
  | 'actividades-archivadas'
  | 'perfil'
  | 'recursos'
  | 'mi-formacion'
  | 'rutas-aprendizaje'
  | 'plantillas'
  | 'mis-diplomas'
  | 'cuentas'
  | 'contenido'
  | 'cursos'
  | 'rutas'
  | 'revisiones'

interface ItemNav {
  id: SeccionApp
  etiqueta: string
  to: string
  Icono?: () => ReactNode
}

function IconoActividades() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <rect
        x="2.5"
        y="2.5"
        width="6.5"
        height="6.5"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <rect
        x="11"
        y="2.5"
        width="6.5"
        height="6.5"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <rect
        x="2.5"
        y="11"
        width="6.5"
        height="6.5"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <rect
        x="11"
        y="11"
        width="6.5"
        height="6.5"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  )
}

function IconoRecursos() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        d="M3 4.5c1.8-1 4.3-1 6 0v11c-1.7-1-4.2-1-6 0v-11ZM17 4.5c-1.8-1-4.3-1-6 0v11c1.7-1 4.2-1 6 0v-11Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconoRutas() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        d="M4.5 16.5a2 2 0 1 0 0-.01M15.5 5.5a2 2 0 1 0 0-.01M6.5 16h5a3 3 0 0 0 0-6h-3a3 3 0 0 1 0-6h5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconoCursos() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        d="m10 4 8 4-8 4-8-4 8-4ZM5.5 10v4c1.2 1.2 2.7 1.8 4.5 1.8s3.3-.6 4.5-1.8v-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconoVolver() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        d="M16 10H4.5M9.5 4.5 4 10l5.5 5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconoCuentas() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="7.5" cy="7" r="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M2.5 16.5c.6-2.6 2.6-4.2 5-4.2s4.4 1.6 5 4.2M13 4.2a3 3 0 0 1 0 5.6M14.8 12.6c1.3.6 2.3 1.9 2.7 3.9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

function IconoAdministracion() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        d="M10 2.5 4 4.8v4.7c0 3.6 2.5 6.6 6 8 3.5-1.4 6-4.4 6-8V4.8L10 2.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="m7.5 10 1.8 1.8 3.3-3.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconoSalir() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        d="M8 17H4.5A1.5 1.5 0 0 1 3 15.5v-11A1.5 1.5 0 0 1 4.5 3H8M13 13.5 17 10l-4-3.5M17 10H7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// Actividades es la primera ramificación de la barra (reunión de noviembre):
// su etiqueta muestra todas y sus consultas reparten las que organizo por
// etapa, las que participo y las archivadas (features/actividades/consultas).
// Dentro de una actividad concreta, su nivel (Creación, Desarrollo, Cierre)
// reemplaza a la barra global.
const ITEMS_NAV_ACTIVIDADES: ItemNav[] = ORDEN_CONSULTAS.map((consulta) => ({
  id: `actividades-${consulta}`,
  etiqueta: INFO_CONSULTA[consulta].titulo,
  to: INFO_CONSULTA[consulta].ruta,
}))

// Mi perfil no es un ítem de la navegación: se abre desde el nombre de la
// cuenta, al pie del menú, que es donde se busca lo que es de uno. Los
// cursos y la ruta recomendada se encuentran dentro de Recursos; Mi
// formación es lo que la persona empezó o guardó del catálogo
// (docs/diseno-desarrollo-formacion.md §7.2).
// Una entrada sin "to" todavía no tiene pantalla: va en el mapa, sin enlace.
// Recursos compartidos es del espacio de equipo (Cuentas/núcleo). El orden
// está por acordarse (observaciones del 12 de noviembre); por ahora no cambia.
type EntradaAprende = ItemNav | { pendiente: string }

const ENTRADAS_APRENDE: EntradaAprende[] = [
  { id: 'recursos', etiqueta: 'Recursos', to: '/recursos' },
  { id: 'mi-formacion', etiqueta: 'Mi formación', to: '/mi-formacion' },
  { pendiente: 'Recursos compartidos' },
  { id: 'rutas-aprendizaje', etiqueta: 'Rutas de aprendizaje', to: '/rutas' },
  { id: 'plantillas', etiqueta: 'Plantillas', to: '/plantillas' },
  { id: 'mis-diplomas', etiqueta: 'Mis diplomas', to: '/mis-diplomas' },
]
const ITEMS_NAV_APRENDE = ENTRADAS_APRENDE.filter((e): e is ItemNav => !('pendiente' in e))

// Solo se muestra a administradores. Es conveniencia de navegación: la
// autorización real la impone el servidor (exigirAdministrador). Las futuras
// herramientas de administración se agregan aquí y aparecen dentro del grupo.
const ITEMS_NAV_ADMIN: ItemNav[] = [
  { id: 'cuentas', etiqueta: 'Cuentas', to: '/admin/cuentas', Icono: IconoCuentas },
  { id: 'contenido', etiqueta: 'Recursos', to: '/admin/contenido', Icono: IconoRecursos },
  { id: 'cursos', etiqueta: 'Cursos', to: '/admin/cursos', Icono: IconoCursos },
  { id: 'rutas', etiqueta: 'Rutas', to: '/admin/rutas', Icono: IconoRutas },
  { id: 'revisiones', etiqueta: 'Revisiones', to: '/admin/revisiones', Icono: IconoCursos },
]

function IconoHistorial() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        d="M4.5 4.8 3.3 3.5M4.5 4.8 3.2 5.9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.5 4.8A6.5 6.5 0 1 1 3.5 11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M10 7v3.3l2.3 1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ItemNavLink({ item, activo }: { item: ItemNav; activo: boolean }) {
  const marca = useMarcasNav()[item.id]
  return (
    <Link
      to={item.to}
      className={[styles.navItem, activo ? styles.navItemActivo : null].filter(Boolean).join(' ')}
      aria-current={activo ? 'page' : undefined}
    >
      {item.Icono ? <item.Icono /> : null}
      {item.etiqueta}
      {marca ? (
        <>
          <span className={styles.marcaAviso} aria-hidden="true" />
          <span className={styles.srOnly}>({marca})</span>
        </>
      ) : null}
    </Link>
  )
}

// Dentro de una actividad (reunión de noviembre) la barra lateral no
// cambia: el encabezado lleva el nombre de la actividad y las subetapas de la
// etapa en curso como pestañas.
function EncabezadoActividad({
  nav,
  ayuda,
  acciones,
}: {
  nav: NavActividad
  ayuda: ReactNode
  acciones: ReactNode
}) {
  return (
    <header className={[styles.topbar, styles.topbarActividad].join(' ')}>
      <div className={styles.actividadFila}>
        <div className={styles.actividadTitulos}>
          <div className={styles.encabezadoTitulo}>
            <h1 className={styles.titulo}>{nav.nombreActividad}</h1>
            {ayuda}
          </div>
          {nav.subtitulos.length > 0 ? (
            <p className={styles.actividadSubtitulo}>{nav.subtitulos.join(' · ')}</p>
          ) : null}
        </div>
        {acciones ? <div className={styles.acciones}>{acciones}</div> : null}
      </div>
      {nav.etapas ? <IndicadorEtapas label="Etapas" pasos={nav.etapas} /> : null}
      <PestanasNav label={nav.nombreActividad} items={nav.pestanas} />
    </header>
  )
}

// Quien organiza, en Proyecto o Proceso: el equipo que revisa, como en
// Evaluación y retroalimentación. Elegir otro lleva a la misma sección.
function SelectorDeEquipo({ selector }: { selector: NonNullable<NavActividad['selectorEquipo']> }) {
  const navigate = useNavigate()
  return (
    <div className={styles.selectorEquipo}>
      <Select
        label="Equipo"
        value={selector.idActual}
        onChange={(evento) => {
          const destino = selector.opciones.find((o) => o.id === evento.target.value)
          if (destino) navigate(destino.to)
        }}
      >
        {selector.opciones.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nombre}
          </option>
        ))}
      </Select>
    </div>
  )
}

// Una pantalla que no es una pestaña (el detalle de alguien, un ajuste de
// Creación en Supervisión): su título con la flecha a donde se regresa.
function TituloDetalle({ titulo, volver }: { titulo: string; volver: DestinoVolver }) {
  return (
    <div className={styles.detalleTitulo}>
      <Link to={volver.to} className={styles.volver} aria-label={`Volver a ${volver.etiqueta}`}>
        <IconoVolver />
      </Link>
      <h2 className={styles.detalleNombre}>{titulo}</h2>
    </div>
  )
}

const CLAVE_DESPLAZAMIENTO = 'co3.barraLateral.desplazamiento'

// Cada pantalla monta su propio AppShell, así que sin esto la barra lateral
// volvería arriba con cada clic: se recuerda dónde estaba (por pestaña) y,
// si el ítem actual quedó fuera de la vista, se lleva justo a ella. Se mide
// a mano en vez de usar scrollIntoView, que también movería la página.
function useDesplazamientoBarra() {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const caja = ref.current
    if (!caja) return
    try {
      const guardado = sessionStorage.getItem(CLAVE_DESPLAZAMIENTO)
      if (guardado) caja.scrollTop = Number(guardado)
    } catch {
      // Sin almacenamiento la barra solo arranca desde arriba.
    }
    const activo = caja.querySelector<HTMLElement>('[aria-current="page"]')
    if (!activo) return
    const margen = 24
    const limites = caja.getBoundingClientRect()
    const item = activo.getBoundingClientRect()
    if (item.top < limites.top) caja.scrollTop -= limites.top - item.top + margen
    else if (item.bottom > limites.bottom) caja.scrollTop += item.bottom - limites.bottom + margen
  }, [])

  return ref
}

function guardarDesplazamiento(evento: UIEvent<HTMLDivElement>) {
  try {
    sessionStorage.setItem(CLAVE_DESPLAZAMIENTO, String(evento.currentTarget.scrollTop))
  } catch {
    // Sin almacenamiento la barra solo no recuerda su posición.
  }
}

export interface AppShellProps {
  seccionActiva: SeccionApp
  titulo: string
  /** Pantalla a la que regresa la flecha. Sin ella (las pantallas raíz) no
   * hay flecha. Fuera de una actividad va junto al título; dentro, toma el
   * lugar de la flecha de la barra lateral (pantallas de detalle, como la
   * bitácora de alguien), para que nunca haya dos flechas. */
  volverA?: string
  /** Sin un destino fijo (un perfil se abre desde varios lugares): la flecha
   * regresa a la pantalla anterior, o a Actividades si se llegó directo. */
  volverAlAnterior?: boolean
  /** Nombre de la pantalla a la que regresa la flecha, para lectores de
   * pantalla ("Volver a Participantes"). */
  volverEtiqueta?: string
  /** La actividad (o el equipo) en que se está: la barra lateral muestra ese
   * nivel y la barra superior agrega el Historial. */
  contexto?: ContextoNav
  /** El "?" junto al título, con la ayuda de esta pantalla (features/ayuda). */
  ayuda?: PistaDePantalla
  acciones?: ReactNode
  children: ReactNode
}

// Shell de la app autenticada: sidebar persistente + barra superior con el
// título de la pantalla. Sigue la guía de Navigation de DESIGN.md (referencia
// Linear: compacto, orientado a etiqueta, activo con fondo primary-subtle;
// cromo de navegación en Paper/Shelf, nunca un bloque de color). Las
// pantallas públicas (Inicio, Ingresar, Registrarse) siguen usando Encabezado.
export function AppShell({
  seccionActiva,
  titulo,
  volverA,
  volverAlAnterior = false,
  volverEtiqueta,
  contexto,
  ayuda,
  acciones,
  children,
}: AppShellProps) {
  const navigate = useNavigate()
  const { usuario } = useSesion()
  const cerrarSesionMutacion = useCerrarSesionEnServidor()
  const olvidarSesion = useOlvidarSesion()
  const navActividad = useNavActividad(contexto)
  const guia = useGuiaInicio()
  const nav = navActividad.nav
  // Si la actividad no se pudo cargar, vuelve el encabezado general: mejor
  // eso que uno vacío.
  const enActividad = Boolean(contexto) && (nav !== null || navActividad.cargando)
  const [historialAbierto, setHistorialAbierto] = useState(false)
  const nombreActividad = nav?.nombreActividad
  // En la barra lateral, una actividad marca la consulta en que aparece.
  const seccionBarra: SeccionApp = nav ? `actividades-${nav.consulta}` : seccionActiva
  // Dentro de una actividad, la flecha va junto al título de las pantallas
  // que no son una pestaña (el destino explícito de un detalle).
  const volverDetalle: DestinoVolver | undefined = volverA
    ? { etiqueta: volverEtiqueta ?? 'Volver', to: volverA }
    : undefined
  const refBarra = useDesplazamientoBarra()
  const {
    abierto: menuAbierto,
    abrir: abrirMenu,
    cerrar: cerrarMenu,
    alHacerClicEnPanel,
    refBoton: refBotonMenu,
    refPanel: refPanelMenu,
    refCerrar: refCerrarMenu,
  } = useMenuMovil()

  // Espera a saber el rol en la actividad: el texto cambia según se organice
  // o se participe.
  const botonAyuda =
    ayuda && !(contexto && navActividad.cargando) ? (
      <BotonAyuda
        key={ayuda}
        idPista={ayuda}
        organiza={nav?.rama !== 'participo'}
        enPausa={guia.visible}
      />
    ) : null
  const accionesActividad =
    acciones || navActividad.idActividad ? (
      <>
        {acciones}
        {/* Panel lateral y no una pantalla (decisión de producto): no saca a
            nadie de donde está. Dentro de un equipo se acota a ese equipo
            (nucleo §5.5). */}
        {navActividad.idActividad ? (
          <Button variant="ghost" size="sm" onClick={() => setHistorialAbierto(true)}>
            <IconoHistorial />
            Historial
          </Button>
        ) : null}
      </>
    ) : null

  // Cada pestaña y cada entrada del historial del navegador dice dónde lleva
  // ("Equipos · Taller de Ecología · Co3"), no el mismo nombre para todo.
  useEffect(() => {
    document.title = [titulo, nombreActividad, 'Co3'].filter(Boolean).join(' · ')
  }, [titulo, nombreActividad])

  // La pestaña que se ve se recuerda: la tarjeta la muestra y abrir la
  // actividad lleva ahí.
  const idActividadNav = navActividad.idActividad
  const etapaMarcada = nav?.marcada?.etapa
  const subetapaMarcada = nav?.marcada?.subetapa
  useEffect(() => {
    if (idActividadNav && etapaMarcada && subetapaMarcada) {
      guardarUltimaSubetapa(idActividadNav, etapaMarcada, subetapaMarcada)
    }
  }, [idActividadNav, etapaMarcada, subetapaMarcada])

  // Y el equipo que revisa quien organiza: Proyecto y Proceso vuelven a él.
  const idEquipoRevisado = nav?.selectorEquipo?.idActual
  useEffect(() => {
    if (idActividadNav && idEquipoRevisado) {
      guardarEquipoSupervisado(idActividadNav, idEquipoRevisado)
    }
  }, [idActividadNav, idEquipoRevisado])

  // Al salir se vuelve a la portada (pedido del 30 de noviembre), no al
  // formulario de ingreso. En tres pasos:
  // 1. Se cierra la sesión en el servidor. Mientras, el botón dice
  //    "Cerrando sesión…"; si falla, se queda aquí con el error y se puede
  //    reintentar: la sesión sigue viva y no se finge lo contrario.
  // 2. Confirmado el cierre, se navega a la portada.
  // 3. La sesión de este navegador se olvida al desmontarse esta pantalla (la
  //    portada no usa AppShell). Si se olvidara antes, BrowserRouter navega
  //    con una transición de React, que espera su turno; la sesión vacía es
  //    urgente y se pinta primero, y la guarda de la pantalla protegida
  //    (RutaProtegida, RutaAdmin), todavía en su ruta, mandaría a /ingresar.
  const olvidarAlSalir = useRef(false)
  useEffect(
    () => () => {
      if (olvidarAlSalir.current) olvidarSesion()
    },
    [olvidarSesion],
  )

  function manejarCerrarSesion() {
    cerrarSesionMutacion.mutate(undefined, {
      onSuccess: () => {
        olvidarAlSalir.current = true
        navigate('/')
      },
    })
  }

  return (
    <div className={styles.layout}>
      <a className={styles.skipLink} href="#contenido">
        Saltar al contenido
      </a>

      {/* Solo en pantallas angostas: la marca y el botón que abre la barra
          lateral, que ahí se esconde (navegacion/useMenuMovil.ts). */}
      <div className={styles.barraMovil}>
        <Link to="/actividades" className={styles.marca}>
          <img src="/co3-marca.png" alt="Co3" className={styles.marcaImg} />
        </Link>
        <button
          ref={refBotonMenu}
          type="button"
          className={styles.botonMenu}
          aria-expanded={menuAbierto}
          aria-controls="barra-lateral"
          onClick={abrirMenu}
        >
          <IconoMenu />
          Menú
        </button>
      </div>

      {menuAbierto ? (
        <div className={styles.fondoMenu} aria-hidden="true" onClick={() => cerrarMenu()} />
      ) : null}

      <aside
        ref={refPanelMenu}
        id="barra-lateral"
        className={[styles.sidebar, menuAbierto ? styles.sidebarAbierta : null]
          .filter(Boolean)
          .join(' ')}
        aria-label="Menú"
        role={menuAbierto ? 'dialog' : undefined}
        aria-modal={menuAbierto || undefined}
        onClick={alHacerClicEnPanel}
      >
        {/* Arriba y abajo quedan fijos (marca y cuenta); solo se
            desplaza la lista de en medio, que es la que puede crecer. */}
        <div className={styles.sidebarCabecera}>
          <Link to="/actividades" className={styles.marca}>
            <img src="/co3-marca.png" alt="Co3" className={styles.marcaImg} />
          </Link>
          <button
            ref={refCerrarMenu}
            type="button"
            className={styles.cerrarMenu}
            aria-label="Cerrar menú"
            onClick={() => cerrarMenu()}
          >
            <IconoCerrar />
          </button>
        </div>

        <div ref={refBarra} className={styles.sidebarDesplazable} onScroll={guardarDesplazamiento}>
          <nav className={styles.nav} aria-label="Principal">
            <GrupoNav
              claveAlmacenamiento="co3.nav.actividades.abierto"
              etiqueta="Actividades"
              Icono={IconoActividades}
              to={INFO_CONSULTA.todas.ruta}
              activo={seccionBarra === 'actividades-todas'}
              contieneActivo={
                ITEMS_NAV_ACTIVIDADES.some((item) => item.id === seccionBarra) ||
                seccionBarra === 'actividades'
              }
              variante="principal"
            >
              {ITEMS_NAV_ACTIVIDADES.map((item) => (
                <ItemNavLink key={item.id} item={item} activo={item.id === seccionBarra} />
              ))}
            </GrupoNav>

            <GrupoNav
              claveAlmacenamiento="co3.nav.aprende.abierto"
              etiqueta="Aprende colaborando"
              Icono={IconoRecursos}
              contieneActivo={ITEMS_NAV_APRENDE.some((item) => item.id === seccionBarra)}
              variante="principal"
            >
              {ENTRADAS_APRENDE.map((entrada) =>
                'pendiente' in entrada ? (
                  <span
                    key={entrada.pendiente}
                    className={[styles.navItem, styles.navItemPendiente].join(' ')}
                  >
                    {entrada.pendiente}
                  </span>
                ) : (
                  <ItemNavLink
                    key={entrada.id}
                    item={entrada}
                    activo={entrada.id === seccionBarra}
                  />
                ),
              )}
            </GrupoNav>

            {usuario?.tipoCuenta === 'administrador' ? (
              <GrupoNav
                claveAlmacenamiento="co3.nav.administracion.abierto"
                etiqueta="Administración"
                Icono={IconoAdministracion}
                contieneActivo={ITEMS_NAV_ADMIN.some((item) => item.id === seccionBarra)}
                variante="seccion"
              >
                {ITEMS_NAV_ADMIN.map((item) => (
                  <ItemNavLink key={item.id} item={item} activo={item.id === seccionBarra} />
                ))}
              </GrupoNav>
            ) : null}
          </nav>
        </div>

        <div className={styles.cuenta}>
          {usuario ? (
            <Link
              to="/perfil"
              className={[
                styles.cuentaInfo,
                seccionActiva === 'perfil' ? styles.cuentaActiva : null,
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label={`${usuario.nombre} ${usuario.apellidoPaterno}, ver mi perfil`}
              aria-current={seccionActiva === 'perfil' ? 'page' : undefined}
            >
              <Avatar
                nombre={usuario.nombre}
                apellidoPaterno={usuario.apellidoPaterno}
                fotoUrl={usuario.fotoUrl}
              />
              <span className={styles.nombreUsuario}>
                {usuario.nombre} {usuario.apellidoPaterno}
              </span>
            </Link>
          ) : null}

          <button
            type="button"
            className={styles.salir}
            onClick={manejarCerrarSesion}
            disabled={cerrarSesionMutacion.isPending || cerrarSesionMutacion.isSuccess}
          >
            <IconoSalir />
            {cerrarSesionMutacion.isPending ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </button>
          {cerrarSesionMutacion.isError ? (
            <p role="alert" className={styles.errorSalir}>
              No pudimos cerrar tu sesión. Intenta de nuevo.
            </p>
          ) : null}
        </div>
      </aside>

      {/* Con el panel abierto, el lector de pantalla tampoco recorre lo de atrás. */}
      <div className={styles.columna} inert={menuAbierto}>
        {enActividad ? (
          nav ? (
            <EncabezadoActividad nav={nav} ayuda={botonAyuda} acciones={accionesActividad} />
          ) : (
            <div className={[styles.topbar, styles.topbarCargando].join(' ')} aria-hidden="true" />
          )
        ) : (
          <header className={styles.topbar}>
            <div className={styles.encabezadoTitulo}>
              {volverAlAnterior && !volverA ? (
                <button
                  type="button"
                  className={styles.volver}
                  aria-label="Volver"
                  onClick={() => {
                    // react-router guarda en history.state el índice de la
                    // entrada; 0 es la primera de esta pestaña.
                    const indice = (window.history.state as { idx?: number } | null)?.idx ?? 0
                    if (indice > 0) navigate(-1)
                    else navigate('/actividades')
                  }}
                >
                  <IconoVolver />
                </button>
              ) : null}
              {volverA ? (
                <Link
                  to={volverA}
                  className={styles.volver}
                  aria-label={volverEtiqueta ? `Volver a ${volverEtiqueta}` : 'Volver'}
                >
                  <IconoVolver />
                </Link>
              ) : null}
              <h1 className={styles.titulo}>{titulo}</h1>
              {botonAyuda}
            </div>
            {accionesActividad ? <div className={styles.acciones}>{accionesActividad}</div> : null}
          </header>
        )}

        <main id="contenido" className={styles.contenido}>
          {nav?.selectorEquipo && nav.selectorEquipo.opciones.length > 0 ? (
            <SelectorDeEquipo selector={nav.selectorEquipo} />
          ) : null}
          {nav && volverDetalle ? <TituloDetalle titulo={titulo} volver={volverDetalle} /> : null}
          {children}
        </main>
      </div>

      <GuiaInicio />

      {navActividad.idActividad ? (
        <PanelHistorial
          idActividad={navActividad.idActividad}
          idEquipo={navActividad.idEquipo ?? undefined}
          idMiMembresia={navActividad.idMiMembresia}
          abierto={historialAbierto}
          onCerrar={() => setHistorialAbierto(false)}
        />
      ) : null}
    </div>
  )
}
