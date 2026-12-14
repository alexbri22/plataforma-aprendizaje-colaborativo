import { QueryClientProvider } from '@tanstack/react-query'
import { Fragment, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import {
  INFO_CONSULTA,
  ORDEN_CONSULTAS,
  PantallaCrearActividad,
  PantallaMisActividades,
  PantallaUnirseConClave,
} from '../features/actividades'
import {
  PantallaContenido,
  PantallaCuentas,
  PantallaCursos,
  PantallaEditarCurso,
  PantallaEditarRuta,
  PantallaRevision,
  PantallaRevisiones,
  PantallaRutas,
  PantallaEditarRecurso,
  RutaAdmin,
} from '../features/administracion'
import { PantallaInicio } from '../features/contenido-publico/PantallaInicio.tsx'
import { PantallaAspectoProceso } from '../features/evaluacion/PantallaAspectoProceso'
import { PantallaDesgloseParticipante } from '../features/evaluacion/PantallaDesgloseParticipante'
import { PantallaResponderPlantilla } from '../features/evaluacion/PantallaResponderPlantilla'
import { PantallaCaracteristicas } from '../features/contenido-publico/PantallaCaracteristicas.tsx'
import { PantallaIngresar, PantallaRegistrarse } from '../features/cuentas'
import {
  PantallaConstancia,
  PantallaCurso,
  PantallaLeccion,
  PantallaMiFormacion,
  PantallaPropuestaCurso,
  PantallaPropuestaRecurso,
  PantallaRecurso,
  PantallaRecursos,
  PantallaFormacionActividad,
  PantallaMisDiplomas,
  PantallaPlantillas,
  PantallaRuta,
  PantallaRutasAprendizaje,
  ProveedorMarcasNav,
} from '../features/formacion'
import {
  PantallaMisReconocimientos,
  PantallaMuestraInsignias,
  PantallaParticipantes,
  PantallaReconocimientosDeParticipante,
} from '../features/insignias'
import { PantallaPerfil, PantallaPerfilDeUsuario } from '../features/perfil'
import {
  PantallaBitacoraDeParticipante,
  PantallaBitacorasDeEquipo,
  PantallaEspacioEquipo,
  PantallaMiBitacora,
} from '../features/seguimiento'
import { queryClient } from './queryClient'
import { RutaProtegida } from './RutaProtegida'
import { RutaSubetapa } from './RutaSubetapa'

// Rutas de actividad anteriores a las etapas, con su equivalente.
const RUTAS_ANTERIORES: Record<string, string> = {
  resumen: 'creacion/descripcion',
  configuracion: 'creacion/planeacion',
  planificar: 'creacion/planeacion',
  inscripcion: 'creacion/inscripcion',
  conformacion: 'creacion/equipos',
  operacion: 'supervision/planeacion',
  equipos: 'creacion/equipos',
  evaluacion: 'supervision/evaluacion',
  cierre: 'cierre/reconocimientos',
  reconocer: 'cierre/reconocimientos',
  calificaciones: 'cierre/calificaciones',
  resultados: 'cierre/calificaciones',
  publicacion: 'cierre/publicacion',
}

// Las pantallas de un equipo comparten ruta con las del mismo tipo en otro
// equipo: sin esto, al cambiar de equipo con el selector React conservaría su
// estado (una confirmación pendiente, un formulario abierto) y lo aplicaría al
// equipo anterior. La clave las monta de nuevo por equipo.
function PorEquipo({ children }: { children: ReactNode }) {
  const { idEquipo } = useParams<{ idEquipo: string }>()
  return <Fragment key={idEquipo}>{children}</Fragment>
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        {/* Avisos de la barra lateral (decisiones nuevas sobre mis propuestas). */}
        <ProveedorMarcasNav>
          <Routes>
            <Route path="/" element={<PantallaInicio />} />
            <Route path="/caracteristicas" element={<PantallaCaracteristicas />} />
            <Route path="/ingresar" element={<PantallaIngresar />} />
            <Route path="/registrarse" element={<PantallaRegistrarse />} />
            {/* Actividades y sus consultas (reunión de noviembre): /actividades
                muestra todas; cada consulta es una ruta propia de la barra
                lateral. Organizo y Participo eran las consultas anteriores. */}
            <Route
              path="/actividades"
              element={
                <RutaProtegida>
                  <PantallaMisActividades consulta="todas" />
                </RutaProtegida>
              }
            />
            {ORDEN_CONSULTAS.map((consulta) => (
              <Route
                key={consulta}
                path={INFO_CONSULTA[consulta].ruta}
                element={
                  <RutaProtegida>
                    <PantallaMisActividades consulta={consulta} />
                  </RutaProtegida>
                }
              />
            ))}
            <Route
              path="/actividades/organizo"
              element={<Navigate to={INFO_CONSULTA.creacion.ruta} replace />}
            />
            <Route
              path="/actividades/participo"
              element={<Navigate to={INFO_CONSULTA.participacion.ruta} replace />}
            />
            <Route
              path="/actividades/nueva"
              element={
                <RutaProtegida>
                  <PantallaCrearActividad />
                </RutaProtegida>
              }
            />
            {/* Dentro de una actividad la ruta lleva la etapa (reunión de
                noviembre); RutaSubetapa solo abre la etapa en curso. Las rutas
                anteriores, sin etapa, llevan a su equivalente. */}
            <Route
              path="/actividades/:id"
              element={
                <RutaProtegida>
                  <RutaSubetapa />
                </RutaProtegida>
              }
            />
            <Route
              path="/actividades/:id/:etapa/:subetapa"
              element={
                <RutaProtegida>
                  <RutaSubetapa />
                </RutaProtegida>
              }
            />
            {Object.entries(RUTAS_ANTERIORES).map(([anterior, nueva]) => (
              <Route
                key={anterior}
                path={`/actividades/:id/${anterior}`}
                element={<Navigate to={`../${nueva}`} relative="path" replace />}
              />
            ))}
            {/* Espacio de equipo (nucleo §9.1): shell de navegación propio
              (AppShellEquipo), scoped por idEquipo y no por idActividad —
              simétrico con PATCH/DELETE /api/equipos/{id}. Sirve tanto al
              participante entrando a su propio equipo como a quien
              organiza revisando el de otro. */}
            <Route path="/equipos/:idEquipo" element={<Navigate to="metas" replace />} />
            <Route
              path="/equipos/:idEquipo/metas"
              element={
                <RutaProtegida>
                  <PorEquipo>
                    <PantallaEspacioEquipo tipo="metas" />
                  </PorEquipo>
                </RutaProtegida>
              }
            />
            <Route
              path="/equipos/:idEquipo/avances"
              element={
                <RutaProtegida>
                  <PorEquipo>
                    <PantallaEspacioEquipo tipo="avances" />
                  </PorEquipo>
                </RutaProtegida>
              }
            />
            <Route
              path="/equipos/:idEquipo/recursos"
              element={
                <RutaProtegida>
                  <PorEquipo>
                    <PantallaEspacioEquipo tipo="recursos" />
                  </PorEquipo>
                </RutaProtegida>
              }
            />
            <Route
              path="/equipos/:idEquipo/planeacion"
              element={
                <RutaProtegida>
                  <PorEquipo>
                    <PantallaEspacioEquipo tipo="planeacion" />
                  </PorEquipo>
                </RutaProtegida>
              }
            />
            <Route
              path="/equipos/:idEquipo/producto"
              element={
                <RutaProtegida>
                  <PorEquipo>
                    <PantallaEspacioEquipo tipo="producto" />
                  </PorEquipo>
                </RutaProtegida>
              }
            />
            {/* Bitácora individual (nucleo §9.3, §9.5): vinculada a la propia
              membresía, no al equipo, pero vive bajo /equipos (decisión de
              producto): se llega aquí desde el espacio de equipo y el
              camino de vuelta es el mismo shell, no una salida hacia
              /actividades. La propia (participante) y la de otro
              (organizador/co-organizador con `leer_bitacoras`) son dos
              rutas distintas porque son dos pantallas distintas: una se
              escribe, la otra es de solo lectura. */}
            <Route
              path="/equipos/:idEquipo/bitacora"
              element={
                <RutaProtegida>
                  <PorEquipo>
                    <PantallaMiBitacora />
                  </PorEquipo>
                </RutaProtegida>
              }
            />
            <Route
              path="/equipos/:idEquipo/bitacoras"
              element={
                <RutaProtegida>
                  <PorEquipo>
                    <PantallaBitacorasDeEquipo />
                  </PorEquipo>
                </RutaProtegida>
              }
            />
            <Route
              path="/equipos/:idEquipo/participantes/:idMembresia/bitacora"
              element={
                <RutaProtegida>
                  <PorEquipo>
                    <PantallaBitacoraDeParticipante />
                  </PorEquipo>
                </RutaProtegida>
              }
            />
            <Route
              path="/actividades/unirse"
              element={
                <RutaProtegida>
                  <PantallaUnirseConClave />
                </RutaProtegida>
              }
            />
            {/* El perfil propio y el básico de otra persona
              (docs/diseno-desarrollo-nucleo.md §6.6). */}
            {/* Espacio individual de formación: cursos empezados y recursos
              guardados (docs/diseno-desarrollo-formacion.md §7.2). */}
            <Route
              path="/mi-formacion"
              element={
                <RutaProtegida>
                  <PantallaMiFormacion />
                </RutaProtegida>
              }
            />
            {/* Formación de la actividad (INT-01, incremento 7 de Formación). */}
            <Route
              path="/actividades/:id/formacion"
              element={
                <RutaProtegida>
                  <PantallaFormacionActividad />
                </RutaProtegida>
              }
            />
            <Route
              path="/mis-diplomas"
              element={
                <RutaProtegida>
                  <PantallaMisDiplomas />
                </RutaProtegida>
              }
            />
            {/* Autoría abierta: proponer y editar mis recursos y cursos (nota del
              incremento 6 de Formación). */}
            <Route
              path="/propuestas/recursos/nuevo"
              element={
                <RutaProtegida>
                  <PantallaPropuestaRecurso />
                </RutaProtegida>
              }
            />
            <Route
              path="/propuestas/recursos/:id"
              element={
                <RutaProtegida>
                  <PantallaPropuestaRecurso />
                </RutaProtegida>
              }
            />
            <Route
              path="/propuestas/cursos/nuevo"
              element={
                <RutaProtegida>
                  <PantallaPropuestaCurso />
                </RutaProtegida>
              }
            />
            <Route
              path="/propuestas/cursos/:id"
              element={
                <RutaProtegida>
                  <PantallaPropuestaCurso />
                </RutaProtegida>
              }
            />
            <Route
              path="/perfil"
              element={
                <RutaProtegida>
                  <PantallaPerfil />
                </RutaProtegida>
              }
            />
            <Route
              path="/usuarios/:id"
              element={
                <RutaProtegida>
                  <PantallaPerfilDeUsuario />
                </RutaProtegida>
              }
            />
            <Route
              path="/insignias"
              element={
                <RutaProtegida>
                  <PantallaMuestraInsignias />
                </RutaProtegida>
              }
            />
            <Route
              path="/actividades/:id/insignias"
              element={
                <RutaProtegida>
                  <PantallaMisReconocimientos />
                </RutaProtegida>
              }
            />
            <Route
              path="/actividades/:id/calificaciones/:idMembresia"
              element={
                <RutaProtegida>
                  <PantallaDesgloseParticipante />
                </RutaProtegida>
              }
            />
            <Route
              path="/equipos/:idEquipo/proceso/:aspecto"
              element={
                <RutaProtegida>
                  <PorEquipo>
                    <PantallaAspectoProceso />
                  </PorEquipo>
                </RutaProtegida>
              }
            />
            <Route
              path="/equipos/:idEquipo/proceso/:aspecto/:idInstrumento"
              element={
                <RutaProtegida>
                  <PorEquipo>
                    <PantallaResponderPlantilla />
                  </PorEquipo>
                </RutaProtegida>
              }
            />
            <Route
              path="/actividades/:id/participantes"
              element={
                <RutaProtegida>
                  <PantallaParticipantes />
                </RutaProtegida>
              }
            />
            <Route
              path="/actividades/:id/participantes/:idMembresia"
              element={
                <RutaProtegida>
                  <PantallaReconocimientosDeParticipante />
                </RutaProtegida>
              }
            />
            {/* Solo administradores; RutaAdmin también redirige a /ingresar
              a quien no tiene sesión. */}
            <Route
              path="/admin/cuentas"
              element={
                <RutaAdmin>
                  <PantallaCuentas />
                </RutaAdmin>
              }
            />
            <Route
              path="/admin/contenido"
              element={
                <RutaAdmin>
                  <PantallaContenido />
                </RutaAdmin>
              }
            />
            <Route
              path="/admin/contenido/nuevo"
              element={
                <RutaAdmin>
                  <PantallaEditarRecurso />
                </RutaAdmin>
              }
            />
            <Route
              path="/admin/contenido/:id"
              element={
                <RutaAdmin>
                  <PantallaEditarRecurso />
                </RutaAdmin>
              }
            />
            <Route
              path="/admin/cursos"
              element={
                <RutaAdmin>
                  <PantallaCursos />
                </RutaAdmin>
              }
            />
            <Route
              path="/admin/cursos/nuevo"
              element={
                <RutaAdmin>
                  <PantallaEditarCurso />
                </RutaAdmin>
              }
            />
            <Route
              path="/admin/cursos/:id"
              element={
                <RutaAdmin>
                  <PantallaEditarCurso />
                </RutaAdmin>
              }
            />
            <Route
              path="/admin/rutas"
              element={
                <RutaAdmin>
                  <PantallaRutas />
                </RutaAdmin>
              }
            />
            <Route
              path="/admin/rutas/nuevo"
              element={
                <RutaAdmin>
                  <PantallaEditarRuta />
                </RutaAdmin>
              }
            />
            <Route
              path="/admin/rutas/:id"
              element={
                <RutaAdmin>
                  <PantallaEditarRuta />
                </RutaAdmin>
              }
            />
            <Route
              path="/admin/revisiones"
              element={
                <RutaAdmin>
                  <PantallaRevisiones />
                </RutaAdmin>
              }
            />
            <Route
              path="/admin/revisiones/:tipo/:id"
              element={
                <RutaAdmin>
                  <PantallaRevision />
                </RutaAdmin>
              }
            />
            {/* Públicas, sin RutaProtegida (docs/diseno-desarrollo-nucleo.md §4.1:
              "contenido formativo" no exige sesión). */}
            <Route path="/recursos" element={<PantallaRecursos />} />
            <Route path="/recursos/:id" element={<PantallaRecurso />} />
            <Route path="/cursos/:id" element={<PantallaCurso />} />
            <Route path="/rutas" element={<PantallaRutasAprendizaje />} />
            <Route path="/rutas/:id" element={<PantallaRuta />} />
            <Route path="/plantillas" element={<PantallaPlantillas />} />
            <Route path="/cursos/:id/lecciones/:idLeccion" element={<PantallaLeccion />} />
            {/* Verificación de una constancia: pública para que la persona pueda
              compartir el enlace (nota del incremento 5 de Formación). */}
            <Route path="/constancias/:folio" element={<PantallaConstancia />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ProveedorMarcasNav>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
