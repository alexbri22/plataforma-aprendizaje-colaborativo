import type {
  AccionRevision,
  AreaHabilidad,
  CriterioPublicacion,
  CuestionarioAutoevaluacion,
  CuestionarioParaResponder,
  DecisionRevision,
  ElementoColaboracion,
  EstatusCurso,
  EstatusRecurso,
  NivelCurso,
  OrigenContenido,
  Paginacion,
  SeccionFormativa,
  TipoConstancia,
  TipoContenido,
  TipoLeccion,
  TipoRecurso,
} from '@plataforma/shared'

const BASE_URL = import.meta.env.VITE_API_URL ?? ''

// Contratos de /api/recursos y /api/admin/recursos
// (docs/diseno-desarrollo-formacion.md §9.3 y §12.6). Espejo de los tipos que
// devuelve apps/api/src/services/formacion/recursos.service.ts.

export interface ArchivoRecurso {
  nombre: string
  /** El formato (MIME): PDF, Word, Excel o PowerPoint. */
  tipo: string
  tamano: number
  url: string
}

export interface ResumenRecurso {
  idRecurso: string
  seccion: SeccionFormativa
  titulo: string
  resumen: string
  tipoRecurso: TipoRecurso
  area: AreaHabilidad | null
  elementos: ElementoColaboracion[]
  duracionMin: number | null
  orden: number
  fechaActualizacion: string
  archivo: ArchivoRecurso | null
}

export interface RecursoPublico extends ResumenRecurso {
  contenido: string
  transcripcion: string
  fuente: string
  licencia: string
}

export interface RecursoAdmin extends RecursoPublico {
  estatus: EstatusRecurso
  /** editorial (del administrador) o propuesta (de un usuario, con revisión). */
  origen: OrigenContenido
  versionFicha: number
  fechaCreacion: string
  autor: { idUsuario: string; nombre: string } | null
}

export interface PaginaDe<T> {
  recursos: T[]
  paginacion: Paginacion
}

export interface ConsultaRecursosAdmin {
  texto?: string
  estatus?: EstatusRecurso
  pagina?: number
  porPagina?: number
}

export interface ConsultaRecursos {
  seccion?: SeccionFormativa
  area?: AreaHabilidad
  tipos?: readonly TipoRecurso[]
  texto?: string
  pagina?: number
  porPagina?: number
}

/** Un recurso visto en su editor: dice en qué cursos se usa. */
export interface RecursoAdminDetalle extends RecursoAdmin {
  usadoEn: { idCurso: string; titulo: string; estatus: EstatusCurso }[]
}

/** Lo que el formulario del panel envía. En una edición todo es opcional. */
export interface DatosRecurso {
  seccion: SeccionFormativa
  titulo: string
  resumen: string
  tipoRecurso: TipoRecurso
  contenido: string
  transcripcion: string
  area: AreaHabilidad | null
  elementos: ElementoColaboracion[]
  duracionMin: number | null
  fuente: string
  licencia: string
  orden: number
  estatus: EstatusRecurso
}

// ---- Cursos: espejo de apps/api/src/services/formacion/cursos.service.ts ----

export interface RecursoDeLeccion {
  idRecurso: string
  titulo: string
  tipoRecurso: TipoRecurso
  estatus: EstatusRecurso
  duracionMin: number | null
}

export interface LeccionAdmin {
  idLeccion: string
  orden: number
  titulo: string
  tipo: TipoLeccion
  contenido: string
  obligatoria: boolean
  duracionMin: number | null
  duracionEfectivaMin: number | null
  recurso: RecursoDeLeccion | null
  /** Solo en una autoevaluación, con la opción correcta de cada pregunta. */
  cuestionario: CuestionarioAutoevaluacion | null
}

export interface ResumenCursoAdmin {
  idCurso: string
  titulo: string
  resumen: string
  area: AreaHabilidad | null
  nivel: NivelCurso | null
  estatus: EstatusCurso
  origen: OrigenContenido
  orden: number
  numLecciones: number
  duracionMin: number
  fechaActualizacion: string
}

export interface CursoAdmin extends ResumenCursoAdmin {
  versionFicha: number
  objetivo: string
  elementos: ElementoColaboracion[]
  practicaFinal: string
  fechaCreacion: string
  autor: { idUsuario: string; nombre: string } | null
  lecciones: LeccionAdmin[]
}

export interface DatosCurso {
  titulo: string
  resumen: string
  objetivo: string
  area: AreaHabilidad | null
  elementos: ElementoColaboracion[]
  nivel: NivelCurso | null
  practicaFinal: string
  estatus: EstatusCurso
}

export interface DatosLeccion {
  titulo: string
  tipo: TipoLeccion
  idRecurso: string | null
  contenido: string
  obligatoria: boolean
  duracionMin: number | null
  /** Solo en una autoevaluación; null en las demás. */
  cuestionario: CuestionarioAutoevaluacion | null
}

export interface ResumenCursoPublico {
  idCurso: string
  titulo: string
  resumen: string
  area: AreaHabilidad | null
  nivel: NivelCurso | null
  elementos: ElementoColaboracion[]
  numLecciones: number
  duracionMin: number
  fechaActualizacion: string
}

export interface LeccionEnIndice {
  idLeccion: string
  orden: number
  titulo: string
  tipo: TipoLeccion
  obligatoria: boolean
  duracionMin: number | null
  disponible: boolean
  tipoRecurso: TipoRecurso | null
}

export interface CursoPublico extends ResumenCursoPublico {
  objetivo: string
  practicaFinal: string
  autor: string | null
  lecciones: LeccionEnIndice[]
}

export interface LeccionPublica extends LeccionEnIndice {
  contenido: string
  /** Solo en una autoevaluación: las preguntas, sin la respuesta correcta. */
  cuestionario: CuestionarioParaResponder | null
  recurso: RecursoPublico | null
  anterior: { idLeccion: string; titulo: string } | null
  siguiente: { idLeccion: string; titulo: string } | null
}

export interface PaginaDeCursos<T> {
  cursos: T[]
  paginacion: Paginacion
}

export interface ConsultaCursos {
  area?: AreaHabilidad
  nivel?: NivelCurso
  elemento?: ElementoColaboracion
  texto?: string
  pagina?: number
  porPagina?: number
}

export class ErrorFormacion extends Error {
  readonly status?: number
  readonly detallePorCampo?: Record<string, string>
  /** Código estable del servidor, para distinguir un error de otro. */
  readonly codigo?: string

  constructor(
    mensaje: string,
    status?: number,
    detallePorCampo?: Record<string, string>,
    codigo?: string,
  ) {
    super(mensaje)
    this.status = status
    this.detallePorCampo = detallePorCampo
    this.codigo = codigo
  }
}

const MENSAJE_SIN_CONEXION =
  'No pudimos conectar con el servidor. Verifica tu conexión e intenta de nuevo.'

async function leerError(respuesta: Response, porDefecto: string): Promise<ErrorFormacion> {
  try {
    const cuerpo = (await respuesta.json()) as {
      mensaje?: unknown
      detallePorCampo?: unknown
      codigo?: unknown
    }
    const mensaje =
      typeof cuerpo.mensaje === 'string' && cuerpo.mensaje.trim() ? cuerpo.mensaje : porDefecto
    const detalle =
      cuerpo.detallePorCampo && typeof cuerpo.detallePorCampo === 'object'
        ? (cuerpo.detallePorCampo as Record<string, string>)
        : undefined
    const codigo = typeof cuerpo.codigo === 'string' ? cuerpo.codigo : undefined
    return new ErrorFormacion(mensaje, respuesta.status, detalle, codigo)
  } catch {
    return new ErrorFormacion(porDefecto, respuesta.status)
  }
}

async function pedir<T>(ruta: string, porDefecto: string, opciones: RequestInit = {}): Promise<T> {
  let respuesta: Response
  try {
    respuesta = await fetch(`${BASE_URL}${ruta}`, { credentials: 'include', ...opciones })
  } catch {
    throw new ErrorFormacion(MENSAJE_SIN_CONEXION)
  }
  if (!respuesta.ok) throw await leerError(respuesta, porDefecto)
  if (respuesta.status === 204) return undefined as T
  return (await respuesta.json()) as T
}

function json(metodo: string, cuerpo: unknown): RequestInit {
  return {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  }
}

/** URL absoluta del archivo de un recurso, para enlazarlo desde la página. */
export function urlArchivo(archivo: ArchivoRecurso): string {
  return `${BASE_URL}${archivo.url}`
}

/** Descarga del archivo para el panel: funciona en cualquier estatus (la
 * pública solo con el recurso publicado), para revisar el PDF de un borrador
 * antes de publicarlo. Lleva la misma marca de versión que la pública para
 * que reemplazar el archivo no muestre el anterior. */
export function urlArchivoAdmin(idRecurso: string, archivo: ArchivoRecurso): string {
  const version = new URL(archivo.url, 'http://x').searchParams.get('v')
  return `${BASE_URL}/api/admin/recursos/${encodeURIComponent(idRecurso)}/archivo${
    version ? `?v=${version}` : ''
  }`
}

// ---- Público ----

function aQuery(consulta: ConsultaRecursos & { estatus?: EstatusRecurso }): string {
  const params = new URLSearchParams()
  if (consulta.seccion) params.set('seccion', consulta.seccion)
  if (consulta.area) params.set('area', consulta.area)
  if (consulta.tipos?.length) params.set('tipo', consulta.tipos.join(','))
  if (consulta.texto) params.set('q', consulta.texto)
  if (consulta.estatus) params.set('estatus', consulta.estatus)
  if (consulta.pagina) params.set('pagina', String(consulta.pagina))
  if (consulta.porPagina) params.set('porPagina', String(consulta.porPagina))
  const query = params.toString()
  return query ? `?${query}` : ''
}

export async function listarRecursos(
  consulta: ConsultaRecursos = {},
): Promise<PaginaDe<ResumenRecurso>> {
  return pedir<PaginaDe<ResumenRecurso>>(
    `/api/recursos${aQuery(consulta)}`,
    'No pudimos cargar los recursos. Intenta de nuevo.',
  )
}

export async function obtenerRecurso(idRecurso: string): Promise<RecursoPublico> {
  const { recurso } = await pedir<{ recurso: RecursoPublico }>(
    `/api/recursos/${encodeURIComponent(idRecurso)}`,
    'No pudimos cargar el recurso. Intenta de nuevo.',
  )
  return recurso
}

// ---- Administración ----

export async function listarRecursosAdmin(
  consulta: ConsultaRecursosAdmin = {},
): Promise<PaginaDe<RecursoAdmin>> {
  return pedir<PaginaDe<RecursoAdmin>>(
    `/api/admin/recursos${aQuery(consulta)}`,
    'No pudimos cargar los recursos. Intenta de nuevo.',
  )
}

export async function obtenerRecursoAdmin(idRecurso: string): Promise<RecursoAdminDetalle> {
  const { recurso } = await pedir<{ recurso: RecursoAdminDetalle }>(
    `/api/admin/recursos/${encodeURIComponent(idRecurso)}`,
    'No pudimos cargar el recurso. Intenta de nuevo.',
  )
  return recurso
}

export async function crearRecurso(datos: Partial<DatosRecurso>): Promise<RecursoAdminDetalle> {
  const { recurso } = await pedir<{ recurso: RecursoAdminDetalle }>(
    '/api/admin/recursos',
    'No pudimos crear el recurso. Revisa los campos e intenta de nuevo.',
    json('POST', datos),
  )
  return recurso
}

export async function actualizarRecurso(
  idRecurso: string,
  cambios: Partial<DatosRecurso> & { versionFicha?: number },
): Promise<RecursoAdminDetalle> {
  const { recurso } = await pedir<{ recurso: RecursoAdminDetalle }>(
    `/api/admin/recursos/${encodeURIComponent(idRecurso)}`,
    'No pudimos guardar el recurso. Revisa los campos e intenta de nuevo.',
    json('PATCH', cambios),
  )
  return recurso
}

export async function eliminarRecurso(idRecurso: string): Promise<void> {
  await pedir<void>(
    `/api/admin/recursos/${encodeURIComponent(idRecurso)}`,
    'No pudimos eliminar el recurso. Intenta de nuevo.',
    { method: 'DELETE' },
  )
}

export async function subirArchivoRecurso(
  idRecurso: string,
  archivo: File,
): Promise<RecursoAdminDetalle> {
  const { recurso } = await pedir<{ recurso: RecursoAdminDetalle }>(
    `/api/admin/recursos/${encodeURIComponent(idRecurso)}/archivo`,
    'No pudimos subir el archivo. Intenta de nuevo.',
    {
      method: 'PUT',
      headers: {
        'Content-Type': archivo.type || 'application/pdf',
        'X-Nombre-Archivo': encodeURIComponent(archivo.name),
      },
      body: archivo,
    },
  )
  return recurso
}

export async function quitarArchivoRecurso(idRecurso: string): Promise<RecursoAdminDetalle> {
  const { recurso } = await pedir<{ recurso: RecursoAdminDetalle }>(
    `/api/admin/recursos/${encodeURIComponent(idRecurso)}/archivo`,
    'No pudimos quitar el archivo. Intenta de nuevo.',
    { method: 'DELETE' },
  )
  return recurso
}

// ---- Cursos públicos ----

function queryCursos(consulta: ConsultaCursos): string {
  const params = new URLSearchParams()
  if (consulta.area) params.set('area', consulta.area)
  if (consulta.nivel) params.set('nivel', consulta.nivel)
  if (consulta.elemento) params.set('elemento', consulta.elemento)
  if (consulta.texto) params.set('q', consulta.texto)
  if (consulta.pagina) params.set('pagina', String(consulta.pagina))
  if (consulta.porPagina) params.set('porPagina', String(consulta.porPagina))
  const query = params.toString()
  return query ? `?${query}` : ''
}

export async function listarCursos(
  consulta: ConsultaCursos = {},
): Promise<PaginaDeCursos<ResumenCursoPublico>> {
  return pedir<PaginaDeCursos<ResumenCursoPublico>>(
    `/api/cursos${queryCursos(consulta)}`,
    'No pudimos cargar los cursos. Intenta de nuevo.',
  )
}

export async function obtenerCurso(idCurso: string): Promise<CursoPublico> {
  const { curso } = await pedir<{ curso: CursoPublico }>(
    `/api/cursos/${encodeURIComponent(idCurso)}`,
    'No pudimos cargar el curso. Intenta de nuevo.',
  )
  return curso
}

export async function obtenerLeccion(idCurso: string, idLeccion: string): Promise<LeccionPublica> {
  const { leccion } = await pedir<{ leccion: LeccionPublica }>(
    `/api/cursos/${encodeURIComponent(idCurso)}/lecciones/${encodeURIComponent(idLeccion)}`,
    'No pudimos cargar la lección. Intenta de nuevo.',
  )
  return leccion
}

// ---- Cursos: administración ----

const rutaCursoAdmin = (idCurso: string) => `/api/admin/cursos/${encodeURIComponent(idCurso)}`

async function pedirCurso(ruta: string, porDefecto: string, opciones?: RequestInit) {
  const { curso } = await pedir<{ curso: CursoAdmin }>(ruta, porDefecto, opciones)
  return curso
}

export async function listarCursosAdmin(
  consulta: Pick<ConsultaCursos, 'pagina' | 'porPagina'> = {},
): Promise<PaginaDeCursos<ResumenCursoAdmin>> {
  return pedir<PaginaDeCursos<ResumenCursoAdmin>>(
    `/api/admin/cursos${queryCursos(consulta)}`,
    'No pudimos cargar los cursos. Intenta de nuevo.',
  )
}

export function obtenerCursoAdmin(idCurso: string): Promise<CursoAdmin> {
  return pedirCurso(rutaCursoAdmin(idCurso), 'No pudimos cargar el curso. Intenta de nuevo.')
}

export function crearCurso(datos: Partial<DatosCurso>): Promise<CursoAdmin> {
  return pedirCurso(
    '/api/admin/cursos',
    'No pudimos crear el curso. Revisa los campos e intenta de nuevo.',
    json('POST', datos),
  )
}

export function actualizarCurso(
  idCurso: string,
  cambios: Partial<DatosCurso> & { versionFicha?: number },
): Promise<CursoAdmin> {
  return pedirCurso(
    rutaCursoAdmin(idCurso),
    'No pudimos guardar el curso. Revisa los campos e intenta de nuevo.',
    json('PATCH', cambios),
  )
}

export async function eliminarCurso(idCurso: string): Promise<void> {
  await pedir<void>(rutaCursoAdmin(idCurso), 'No pudimos eliminar el curso. Intenta de nuevo.', {
    method: 'DELETE',
  })
}

export function agregarLeccion(idCurso: string, datos: Partial<DatosLeccion>): Promise<CursoAdmin> {
  return pedirCurso(
    `${rutaCursoAdmin(idCurso)}/lecciones`,
    'No pudimos agregar la lección. Intenta de nuevo.',
    json('POST', datos),
  )
}

export function actualizarLeccion(
  idCurso: string,
  idLeccion: string,
  cambios: Partial<DatosLeccion>,
): Promise<CursoAdmin> {
  return pedirCurso(
    `${rutaCursoAdmin(idCurso)}/lecciones/${encodeURIComponent(idLeccion)}`,
    'No pudimos guardar la lección. Intenta de nuevo.',
    json('PATCH', cambios),
  )
}

export function eliminarLeccion(idCurso: string, idLeccion: string): Promise<CursoAdmin> {
  return pedirCurso(
    `${rutaCursoAdmin(idCurso)}/lecciones/${encodeURIComponent(idLeccion)}`,
    'No pudimos quitar la lección. Intenta de nuevo.',
    { method: 'DELETE' },
  )
}

export function reordenarLecciones(idCurso: string, lecciones: string[]): Promise<CursoAdmin> {
  return pedirCurso(
    `${rutaCursoAdmin(idCurso)}/lecciones/orden`,
    'No pudimos reordenar las lecciones. Intenta de nuevo.',
    json('PUT', { lecciones }),
  )
}

// ---- Progreso personal: espejo de apps/api/src/services/formacion/progreso.service.ts ----
//
// Todo exige sesión y es de la propia persona (/api/me y las acciones sobre
// un curso). Leer cursos sigue siendo libre; esto solo guarda el avance.

export interface ReflexionPropia {
  idLeccion: string
  texto: string
  fechaActualizacion: string
}

export interface SiguienteLeccion {
  idLeccion: string
  titulo: string
}

export interface MiProgresoCurso {
  idCurso: string
  inscrito: boolean
  fechaInicio: string | null
  fechaFinalizacion: string | null
  leccionesCompletadas: string[]
  /** Lecciones que cuentan para terminar: obligatorias y disponibles. */
  total: number
  completadas: number
  porcentaje: number
  siguiente: SiguienteLeccion | null
  reflexiones: ReflexionPropia[]
  /** Mis resultados en las autoevaluaciones del curso; solo los veo yo. */
  autoevaluaciones: MiAutoevaluacion[]
}

export interface MiAutoevaluacion {
  idLeccion: string
  intentos: number
  mejorPorcentaje: number
  aprobada: boolean
}

export interface ResultadoMarcar {
  progreso: MiProgresoCurso
  /** True solo en la marca que terminó el curso. */
  cursoCompletadoAhora: boolean
  /** Las constancias que emitió esta marca: la del curso y las de las rutas
   * que terminó con él. */
  constanciasNuevas: ConstanciaResumen[]
}

function rutaCursoPublico(idCurso: string): string {
  return `/api/cursos/${encodeURIComponent(idCurso)}`
}

export async function obtenerMiProgreso(idCurso: string): Promise<MiProgresoCurso> {
  const { progreso } = await pedir<{ progreso: MiProgresoCurso }>(
    `/api/me/cursos/${encodeURIComponent(idCurso)}`,
    'No pudimos cargar tu progreso. Intenta de nuevo.',
  )
  return progreso
}

export async function inscribirse(idCurso: string): Promise<MiProgresoCurso> {
  const { progreso } = await pedir<{ progreso: MiProgresoCurso }>(
    `${rutaCursoPublico(idCurso)}/inscripcion`,
    'No pudimos empezar el curso. Intenta de nuevo.',
    { method: 'POST' },
  )
  return progreso
}

export function marcarLeccion(
  idCurso: string,
  idLeccion: string,
  completada: boolean,
): Promise<ResultadoMarcar> {
  return pedir<ResultadoMarcar>(
    `${rutaCursoPublico(idCurso)}/lecciones/${encodeURIComponent(idLeccion)}/completada`,
    completada
      ? 'No pudimos marcar la lección. Intenta de nuevo.'
      : 'No pudimos desmarcar la lección. Intenta de nuevo.',
    { method: completada ? 'PUT' : 'DELETE' },
  )
}

export async function guardarReflexion(
  idCurso: string,
  idLeccion: string,
  texto: string,
): Promise<ReflexionPropia | null> {
  const { reflexion } = await pedir<{ reflexion: ReflexionPropia | null }>(
    `${rutaCursoPublico(idCurso)}/lecciones/${encodeURIComponent(idLeccion)}/reflexion`,
    'No pudimos guardar tu reflexión. Intenta de nuevo.',
    json('PUT', { texto }),
  )
  return reflexion
}

/** Un intento calificado. La opción correcta (indiceCorrecto) solo llega al
 * aprobar; antes, solo si acertaste y la retroalimentación de lo que elegiste. */
export interface ResultadoAutoevaluacion extends ResultadoMarcar {
  aciertos: number
  total: number
  porcentaje: number
  minimoAprobatorio: number
  aprobada: boolean
  preguntas: { correcta: boolean; retroalimentacion: string; indiceCorrecto: number | null }[]
}

export function responderAutoevaluacion(
  idCurso: string,
  idLeccion: string,
  respuestas: number[],
): Promise<ResultadoAutoevaluacion> {
  return pedir<ResultadoAutoevaluacion>(
    `${rutaCursoPublico(idCurso)}/lecciones/${encodeURIComponent(idLeccion)}/autoevaluacion`,
    'No pudimos revisar tus respuestas. Intenta de nuevo.',
    json('POST', { respuestas }),
  )
}

export interface MiCurso {
  idCurso: string
  titulo: string
  /** Un curso retirado sigue en la lista de quien lo empezó, sin "Seguir". */
  estatus: 'publicado' | 'retirado'
  fechaInicio: string
  fechaFinalizacion: string | null
  fechaUltimaActividad: string
  total: number
  completadas: number
  porcentaje: number
  siguiente: SiguienteLeccion | null
}

export interface MiFormacion {
  /** El más reciente primero: el primero publicado es "Continúa aprendiendo". */
  enCurso: MiCurso[]
  completados: MiCurso[]
}

export function obtenerMiFormacion(): Promise<MiFormacion> {
  return pedir<MiFormacion>('/api/me/formacion', 'No pudimos cargar tus cursos. Intenta de nuevo.')
}

// ---- Recursos guardados (biblioteca personal) ----

function rutaGuardado(idRecurso: string): string {
  return `/api/me/recursos-guardados/${encodeURIComponent(idRecurso)}`
}

export function listarRecursosGuardados(
  pagina: number,
  porPagina: number,
): Promise<PaginaDe<ResumenRecurso>> {
  return pedir<PaginaDe<ResumenRecurso>>(
    `/api/me/recursos-guardados?pagina=${pagina}&porPagina=${porPagina}`,
    'No pudimos cargar tus recursos guardados. Intenta de nuevo.',
  )
}

export async function estaGuardado(idRecurso: string): Promise<boolean> {
  const { guardado } = await pedir<{ guardado: boolean }>(
    rutaGuardado(idRecurso),
    'No pudimos saber si guardaste este recurso.',
  )
  return guardado
}

export function cambiarGuardado(idRecurso: string, guardar: boolean): Promise<void> {
  return pedir<void>(
    rutaGuardado(idRecurso),
    guardar
      ? 'No pudimos guardar el recurso. Intenta de nuevo.'
      : 'No pudimos quitar el recurso de tus guardados. Intenta de nuevo.',
    { method: guardar ? 'PUT' : 'DELETE' },
  )
}

// ---- Rutas de aprendizaje: administración (espejo de rutas.service.ts) ----

export interface CursoDeRuta extends ResumenCursoPublico {
  estatus: EstatusRecurso
  /** False si el curso ya no está publicado: sigue en la ruta pero no se abre. */
  disponible: boolean
}

/** Lo que se calcula de los cursos disponibles de la ruta. */
export interface DerivadoRuta {
  elementos: { elemento: ElementoColaboracion; cursos: number }[]
  nivelInicial: NivelCurso | null
  duracionMin: number
  numCursos: number
}

export interface ResumenRutaAdmin {
  idRuta: string
  titulo: string
  finalidad: string
  estatus: EstatusRecurso
  destacada: boolean
  orden: number
  numCursos: number
  fechaActualizacion: string
}

export interface RutaAdmin extends ResumenRutaAdmin {
  descripcion: string
  versionFicha: number
  fechaCreacion: string
  autor: { idUsuario: string; nombre: string } | null
  cursos: CursoDeRuta[]
  derivado: DerivadoRuta
}

export interface DatosRuta {
  titulo: string
  finalidad: string
  descripcion: string
  destacada: boolean
  orden: number
  estatus: EstatusRecurso
}

export interface PaginaDeRutas {
  rutas: ResumenRutaAdmin[]
  paginacion: Paginacion
}

function rutaRutaAdmin(idRuta: string): string {
  return `/api/admin/rutas/${encodeURIComponent(idRuta)}`
}

async function pedirRuta(ruta: string, porDefecto: string, opciones?: RequestInit) {
  const respuesta = await pedir<{ ruta: RutaAdmin }>(ruta, porDefecto, opciones)
  return respuesta.ruta
}

export function listarRutasAdmin(pagina: number): Promise<PaginaDeRutas> {
  return pedir<PaginaDeRutas>(
    `/api/admin/rutas?pagina=${pagina}`,
    'No pudimos cargar las rutas. Intenta de nuevo.',
  )
}

export function obtenerRutaAdmin(idRuta: string): Promise<RutaAdmin> {
  return pedirRuta(rutaRutaAdmin(idRuta), 'No pudimos cargar la ruta. Intenta de nuevo.')
}

export function crearRuta(datos: Partial<DatosRuta>): Promise<RutaAdmin> {
  return pedirRuta(
    '/api/admin/rutas',
    'No pudimos crear la ruta. Revisa los campos e intenta de nuevo.',
    json('POST', datos),
  )
}

export function actualizarRuta(
  idRuta: string,
  cambios: Partial<DatosRuta> & { versionFicha?: number },
): Promise<RutaAdmin> {
  return pedirRuta(
    rutaRutaAdmin(idRuta),
    'No pudimos guardar la ruta. Intenta de nuevo.',
    json('PATCH', cambios),
  )
}

export function reemplazarCursosRuta(
  idRuta: string,
  cursos: string[],
  versionFicha?: number,
): Promise<RutaAdmin> {
  return pedirRuta(
    `${rutaRutaAdmin(idRuta)}/cursos`,
    'No pudimos guardar los cursos de la ruta. Intenta de nuevo.',
    json('PUT', { cursos, versionFicha }),
  )
}

export function eliminarRuta(idRuta: string): Promise<void> {
  return pedir<void>(rutaRutaAdmin(idRuta), 'No pudimos eliminar la ruta. Intenta de nuevo.', {
    method: 'DELETE',
  })
}

// ---- Rutas de aprendizaje: público, recomendación y preferencias ----

export interface CursoDeRutaPublico {
  idCurso: string
  titulo: string
  nivel: NivelCurso | null
  duracionMin: number
  disponible: boolean
}

export interface ResumenRutaPublica {
  idRuta: string
  titulo: string
  finalidad: string
  destacada: boolean
  derivado: DerivadoRuta
  cursos: CursoDeRutaPublico[]
}

export interface RutaPublica extends ResumenRutaPublica {
  descripcion: string
}

/** Por página al pedir el catálogo de rutas: el máximo que admite la API. */
const POR_PAGINA_RUTAS = 50

/**
 * El catálogo completo de rutas publicadas. La API pagina (máximo 50 por
 * página) y la sección de /recursos las muestra todas, así que se recorren
 * todas las páginas: con solo la primera, desde la ruta 51 las demás
 * desaparecían sin forma de llegar a ellas.
 */
export async function listarRutas(): Promise<{
  rutas: ResumenRutaPublica[]
  paginacion: Paginacion
}> {
  const pedirPagina = (pagina: number) =>
    pedir<{ rutas: ResumenRutaPublica[]; paginacion: Paginacion }>(
      `/api/rutas?pagina=${pagina}&porPagina=${POR_PAGINA_RUTAS}`,
      'No pudimos cargar las rutas de aprendizaje. Intenta de nuevo.',
    )
  const primera = await pedirPagina(1)
  const resto = await Promise.all(
    Array.from({ length: Math.max(0, primera.paginacion.totalPaginas - 1) }, (_, i) =>
      pedirPagina(i + 2),
    ),
  )
  return {
    rutas: [primera, ...resto].flatMap((p) => p.rutas),
    paginacion: primera.paginacion,
  }
}

export async function obtenerRuta(idRuta: string): Promise<RutaPublica> {
  const { ruta } = await pedir<{ ruta: RutaPublica }>(
    `/api/rutas/${encodeURIComponent(idRuta)}`,
    'No pudimos cargar la ruta. Intenta de nuevo.',
  )
  return ruta
}

export type SenalRecomendacion = 'interes' | 'brecha' | 'continuidad' | 'nivel'

export interface RutaRecomendada {
  idRuta: string
  /** De 0 a 100. */
  puntaje: number
  senales: Record<SenalRecomendacion, number | null>
  razones: string[]
  avance: { completados: number; total: number }
  ruta: {
    idRuta: string
    titulo: string
    finalidad: string
    destacada: boolean
    derivado: DerivadoRuta
    cursos: (Omit<CursoDeRutaPublico, 'disponible'> & {
      disponible: boolean
      estado: 'pendiente' | 'en_curso' | 'completado'
    })[]
  }
}

export interface Recomendaciones {
  /** "editorial" si todavía no hay datos de la persona. */
  modo: 'personalizado' | 'editorial'
  recomendaciones: RutaRecomendada[]
}

export function obtenerRecomendaciones(limite = 3): Promise<Recomendaciones> {
  return pedir<Recomendaciones>(
    `/api/me/rutas/recomendadas?limite=${limite}`,
    'No pudimos cargar tus recomendaciones. Intenta de nuevo.',
  )
}

export async function obtenerPreferencias(): Promise<ElementoColaboracion[]> {
  const { preferencias } = await pedir<{ preferencias: { elementos: ElementoColaboracion[] } }>(
    '/api/me/preferencias-formativas',
    'No pudimos cargar lo que quieres fortalecer.',
  )
  return preferencias.elementos
}

export async function guardarPreferencias(
  elementos: ElementoColaboracion[],
): Promise<ElementoColaboracion[]> {
  const { preferencias } = await pedir<{ preferencias: { elementos: ElementoColaboracion[] } }>(
    '/api/me/preferencias-formativas',
    'No pudimos guardar lo que quieres fortalecer. Intenta de nuevo.',
    json('PUT', { elementos }),
  )
  return preferencias.elementos
}

// ---- Constancias de finalización (nota del incremento 5; espejo de
// constancias.service.ts) ----
//
// Las emite el servidor al terminar un curso o una ruta. Las mías exigen
// sesión; las de otra persona también, y llegan vacías si no las hizo
// públicas; la verificación por folio es pública.

export interface ConstanciaResumen {
  folio: string
  tipo: TipoConstancia
  titulo: string
  /** En una ruta, cuántos cursos contaron; en un curso, 0. */
  numCursos: number
  fechaFinalizacion: string
}

export interface ConstanciaPropia extends ConstanciaResumen {
  idCurso: string | null
  idRuta: string | null
}

export interface MisConstancias {
  constancias: ConstanciaPropia[]
  /** Si se muestran en mi perfil. Ocultas por defecto. */
  publicas: boolean
}

export interface ConstanciaVerificada extends ConstanciaPropia {
  nombre: string
  elementos: ElementoColaboracion[]
  duracionMin: number
  titulosCursos: string[]
  fechaEmision: string
  /** Si el curso o la ruta se sigue ofreciendo. La constancia vale igual. */
  enCatalogo: boolean
}

export function obtenerMisConstancias(): Promise<MisConstancias> {
  return pedir<MisConstancias>(
    '/api/me/constancias',
    'No pudimos cargar tus constancias. Intenta de nuevo.',
  )
}

export async function cambiarVisibilidadConstancias(publicas: boolean): Promise<boolean> {
  const respuesta = await pedir<{ publicas: boolean }>(
    '/api/me/constancias/visibilidad',
    publicas
      ? 'No pudimos mostrar tus constancias. Intenta de nuevo.'
      : 'No pudimos ocultar tus constancias. Intenta de nuevo.',
    json('PUT', { publicas }),
  )
  return respuesta.publicas
}

export async function obtenerConstanciasDeUsuario(idUsuario: string): Promise<ConstanciaResumen[]> {
  const { constancias } = await pedir<{ constancias: ConstanciaResumen[] }>(
    `/api/usuarios/${encodeURIComponent(idUsuario)}/constancias`,
    'No pudimos cargar las constancias de esta persona.',
  )
  return constancias
}

export async function verificarConstancia(folio: string): Promise<ConstanciaVerificada> {
  const { constancia } = await pedir<{ constancia: ConstanciaVerificada }>(
    `/api/constancias/${encodeURIComponent(folio)}`,
    'No pudimos verificar esta constancia. Intenta de nuevo.',
  )
  return constancia
}

// ---- Autoría abierta: propuestas del autor (espejo de revision.service.ts;
// nota del incremento 6) ----
//
// El autor trabaja en /api/me/propuestas, siempre sobre lo suyo. Usa los
// mismos editores que el panel, con estas llamadas en vez de las de
// /api/admin.

export interface EntradaHistorial {
  accion: AccionRevision
  motivo: string
  criterios: CriterioPublicacion[]
  fecha: string
  /** Solo en la vista del administrador. */
  actor?: string | null
}

export interface EstadoRevision {
  fechaEnvio: string | null
  /** Una decisión que el autor todavía no ha visto. */
  decisionSinVer: boolean
  historial: EntradaHistorial[]
}

export type PropuestaRecurso = RecursoAdminDetalle & { revision: EstadoRevision }
export type PropuestaCurso = CursoAdmin & { revision: EstadoRevision }

export interface UltimaDecision {
  accion: AccionRevision
  motivo: string
  fecha: string
}

export interface PropuestaResumen {
  tipo: TipoContenido
  id: string
  titulo: string
  estatus: EstatusRecurso
  fechaActualizacion: string
  fechaEnvio: string | null
  decisionSinVer: boolean
  ultimaDecision: UltimaDecision | null
}

export interface MisPropuestas {
  propuestas: PropuestaResumen[]
  avisosPendientes: number
}

const rutaPropuesta = (tipo: TipoContenido, id: string) =>
  `/api/me/propuestas/${tipo === 'recurso' ? 'recursos' : 'cursos'}/${encodeURIComponent(id)}`

export function listarMisPropuestas(): Promise<MisPropuestas> {
  return pedir<MisPropuestas>('/api/me/propuestas', 'No pudimos cargar tus propuestas.')
}

export async function contarAvisosPropuestas(): Promise<number> {
  const { pendientes } = await pedir<{ pendientes: number }>(
    '/api/me/propuestas/avisos',
    'No pudimos revisar tus avisos.',
  )
  return pendientes
}

async function pedirPropuestaRecurso(ruta: string, porDefecto: string, opciones?: RequestInit) {
  const { recurso } = await pedir<{ recurso: PropuestaRecurso }>(ruta, porDefecto, opciones)
  return recurso
}

export function obtenerPropuestaRecurso(id: string): Promise<PropuestaRecurso> {
  return pedirPropuestaRecurso(rutaPropuesta('recurso', id), 'No pudimos cargar tu propuesta.')
}

export function crearPropuestaRecurso(datos: Partial<DatosRecurso>): Promise<PropuestaRecurso> {
  return pedirPropuestaRecurso(
    '/api/me/propuestas/recursos',
    'No pudimos crear tu propuesta. Revisa los campos e intenta de nuevo.',
    json('POST', datos),
  )
}

export function actualizarPropuestaRecurso(
  id: string,
  cambios: Partial<DatosRecurso> & { versionFicha?: number },
): Promise<PropuestaRecurso> {
  return pedirPropuestaRecurso(
    rutaPropuesta('recurso', id),
    'No pudimos guardar tu propuesta. Revisa los campos e intenta de nuevo.',
    json('PATCH', cambios),
  )
}

export function subirArchivoPropuesta(id: string, archivo: File): Promise<PropuestaRecurso> {
  return pedirPropuestaRecurso(
    `${rutaPropuesta('recurso', id)}/archivo`,
    'No pudimos subir el archivo. Intenta de nuevo.',
    {
      method: 'PUT',
      headers: {
        'Content-Type': archivo.type || 'application/pdf',
        'X-Nombre-Archivo': encodeURIComponent(archivo.name),
      },
      body: archivo,
    },
  )
}

export function quitarArchivoPropuesta(id: string): Promise<PropuestaRecurso> {
  return pedirPropuestaRecurso(
    `${rutaPropuesta('recurso', id)}/archivo`,
    'No pudimos quitar el archivo. Intenta de nuevo.',
    { method: 'DELETE' },
  )
}

/** El PDF de mi propuesta, en cualquier estado. */
export function urlArchivoPropuesta(id: string, archivo: ArchivoRecurso): string {
  const version = new URL(archivo.url, 'http://x').searchParams.get('v')
  return `${BASE_URL}${rutaPropuesta('recurso', id)}/archivo${version ? `?v=${version}` : ''}`
}

async function pedirPropuestaCurso(ruta: string, porDefecto: string, opciones?: RequestInit) {
  const { curso } = await pedir<{ curso: PropuestaCurso }>(ruta, porDefecto, opciones)
  return curso
}

export function obtenerPropuestaCurso(id: string): Promise<PropuestaCurso> {
  return pedirPropuestaCurso(rutaPropuesta('curso', id), 'No pudimos cargar tu propuesta.')
}

export function crearPropuestaCurso(datos: Partial<DatosCurso>): Promise<PropuestaCurso> {
  return pedirPropuestaCurso(
    '/api/me/propuestas/cursos',
    'No pudimos crear tu propuesta. Revisa los campos e intenta de nuevo.',
    json('POST', datos),
  )
}

export function actualizarPropuestaCurso(
  id: string,
  cambios: Partial<DatosCurso> & { versionFicha?: number },
): Promise<PropuestaCurso> {
  return pedirPropuestaCurso(
    rutaPropuesta('curso', id),
    'No pudimos guardar tu propuesta. Revisa los campos e intenta de nuevo.',
    json('PATCH', cambios),
  )
}

export function agregarLeccionPropuesta(
  id: string,
  datos: Partial<DatosLeccion>,
): Promise<PropuestaCurso> {
  return pedirPropuestaCurso(
    `${rutaPropuesta('curso', id)}/lecciones`,
    'No pudimos agregar la lección. Intenta de nuevo.',
    json('POST', datos),
  )
}

export function actualizarLeccionPropuesta(
  id: string,
  idLeccion: string,
  cambios: Partial<DatosLeccion>,
): Promise<PropuestaCurso> {
  return pedirPropuestaCurso(
    `${rutaPropuesta('curso', id)}/lecciones/${encodeURIComponent(idLeccion)}`,
    'No pudimos guardar la lección. Intenta de nuevo.',
    json('PATCH', cambios),
  )
}

export function eliminarLeccionPropuesta(id: string, idLeccion: string): Promise<PropuestaCurso> {
  return pedirPropuestaCurso(
    `${rutaPropuesta('curso', id)}/lecciones/${encodeURIComponent(idLeccion)}`,
    'No pudimos quitar la lección. Intenta de nuevo.',
    { method: 'DELETE' },
  )
}

export function reordenarLeccionesPropuesta(
  id: string,
  lecciones: string[],
): Promise<PropuestaCurso> {
  return pedirPropuestaCurso(
    `${rutaPropuesta('curso', id)}/lecciones/orden`,
    'No pudimos reordenar las lecciones. Intenta de nuevo.',
    json('PUT', { lecciones }),
  )
}

export async function eliminarPropuesta(tipo: TipoContenido, id: string): Promise<void> {
  await pedir<void>(
    rutaPropuesta(tipo, id),
    'No pudimos eliminar tu propuesta. Intenta de nuevo.',
    {
      method: 'DELETE',
    },
  )
}

export async function enviarPropuesta(tipo: TipoContenido, id: string): Promise<void> {
  await pedir<void>(
    `${rutaPropuesta(tipo, id)}/envio`,
    'No pudimos enviar tu propuesta. Intenta de nuevo.',
    { method: 'POST' },
  )
}

export async function cancelarEnvioPropuesta(tipo: TipoContenido, id: string): Promise<void> {
  await pedir<void>(
    `${rutaPropuesta(tipo, id)}/envio`,
    'No pudimos cancelar el envío. Intenta de nuevo.',
    { method: 'DELETE' },
  )
}

export async function marcarAvisoVisto(tipo: TipoContenido, id: string): Promise<void> {
  await pedir<void>(`${rutaPropuesta(tipo, id)}/aviso-visto`, 'No pudimos guardar el aviso.', {
    method: 'PUT',
  })
}

// ---- Revisión: la cola del administrador ----

export interface ElementoCola {
  tipo: TipoContenido
  id: string
  titulo: string
  autor: string | null
  fechaEnvio: string
}

export type ContenidoEnRevision =
  | { tipo: 'recurso'; recurso: RecursoAdminDetalle; historial: EntradaHistorial[] }
  | { tipo: 'curso'; curso: CursoAdmin; historial: EntradaHistorial[] }

export interface DatosDecision {
  decision: DecisionRevision
  motivo: string
  criterios: CriterioPublicacion[]
}

const rutaRevision = (tipo: TipoContenido, id: string) =>
  `/api/admin/revisiones/${tipo === 'recurso' ? 'recursos' : 'cursos'}/${encodeURIComponent(id)}`

/** Una página de la cola; `pagina` empieza en 1, como en la API. */
export function listarColaRevision(
  pagina: number,
): Promise<{ propuestas: ElementoCola[]; paginacion: Paginacion }> {
  return pedir<{ propuestas: ElementoCola[]; paginacion: Paginacion }>(
    `/api/admin/revisiones?pagina=${pagina}`,
    'No pudimos cargar la cola de revisión.',
  )
}

export function obtenerRevision(tipo: TipoContenido, id: string): Promise<ContenidoEnRevision> {
  return pedir<ContenidoEnRevision>(rutaRevision(tipo, id), 'No pudimos cargar la propuesta.')
}

export async function decidirRevision(
  tipo: TipoContenido,
  id: string,
  datos: DatosDecision,
): Promise<EstatusRecurso> {
  const { estatus } = await pedir<{ estatus: EstatusRecurso }>(
    `${rutaRevision(tipo, id)}/decision`,
    'No pudimos guardar la decisión. Intenta de nuevo.',
    json('POST', datos),
  )
  return estatus
}

// ---- Formación de una actividad (INT-01, incremento 7) ----

export type EstadoEnCurso = 'sin_empezar' | 'en_curso' | 'terminado'

export interface CursoAsignado {
  idAsignacion: string
  requerido: boolean
  fechaAsignacion: string
  /** Null: para todo el grupo. */
  destinatario: { idMembresia: string; nombre: string } | null
  curso: {
    idCurso: string
    titulo: string
    resumen: string
    duracionMin: number
    numLecciones: number
    /** False si el curso se retiró del catálogo. */
    disponible: boolean
  }
  /** Solo para quien participa: su propio estado. */
  miEstado?: EstadoEnCurso
  /** Solo para quien participa: asignado después de la última vez que vio la
   * formación de la actividad. */
  nuevo?: boolean
  /** Solo para quien organiza: quién lo terminó y cuándo, nada más. */
  avance?: { idMembresia: string; nombre: string; fechaFinalizacion: string | null }[]
}

export interface FormacionDeActividad {
  vista: 'organiza' | 'participa'
  puedeConfigurar: boolean
  /** Solo para quien participa: cuántos cursos no ha visto. */
  sinVer?: number
  asignaciones: CursoAsignado[]
  /** Solo para quien organiza: a quién se le puede asignar un curso. */
  participantes?: { idMembresia: string; nombre: string }[]
}

export interface DatosAsignacion {
  idCurso: string
  requerido: boolean
  /** Null: para todo el grupo. */
  idMembresia: string | null
}

function rutaFormacionActividad(idActividad: string): string {
  return `/api/actividades/${encodeURIComponent(idActividad)}/formacion`
}

/** Un curso que me asignaron en una de mis actividades (para Mi formación). */
export interface CursoDeMisActividades {
  idAsignacion: string
  requerido: boolean
  actividad: { idActividad: string; nombre: string }
  curso: CursoAsignado['curso']
  miEstado: EstadoEnCurso
}

// GET /api/me/formacion/actividades: lo que me pidieron en las actividades
// donde participo, primero lo requerido.
export async function listarMisCursosDeActividades(): Promise<CursoDeMisActividades[]> {
  const { cursos } = await pedir<{ cursos: CursoDeMisActividades[] }>(
    '/api/me/formacion/actividades',
    'No pudimos cargar los cursos de tus actividades. Intenta de nuevo.',
  )
  return cursos
}

export function obtenerFormacionDeActividad(idActividad: string): Promise<FormacionDeActividad> {
  return pedir<FormacionDeActividad>(
    rutaFormacionActividad(idActividad),
    'No pudimos cargar los cursos de la actividad. Intenta de nuevo.',
  )
}

export function asignarCursoActividad(
  idActividad: string,
  datos: DatosAsignacion,
): Promise<FormacionDeActividad> {
  return pedir<FormacionDeActividad>(
    rutaFormacionActividad(idActividad),
    'No pudimos asignar el curso. Intenta de nuevo.',
    json('POST', datos),
  )
}

export function cambiarRequeridoActividad(
  idActividad: string,
  idAsignacion: string,
  requerido: boolean,
): Promise<FormacionDeActividad> {
  return pedir<FormacionDeActividad>(
    `${rutaFormacionActividad(idActividad)}/${encodeURIComponent(idAsignacion)}`,
    'No pudimos cambiar el curso. Intenta de nuevo.',
    json('PATCH', { requerido }),
  )
}

/** Quien participa vio sus cursos: dejan de ser nuevos. */
export function marcarFormacionVista(idActividad: string): Promise<void> {
  return pedir<void>(
    `${rutaFormacionActividad(idActividad)}/vista`,
    'No pudimos marcar tus cursos como vistos.',
    { method: 'PUT' },
  )
}

export function quitarAsignacionActividad(
  idActividad: string,
  idAsignacion: string,
): Promise<FormacionDeActividad> {
  return pedir<FormacionDeActividad>(
    `${rutaFormacionActividad(idActividad)}/${encodeURIComponent(idAsignacion)}`,
    'No pudimos quitar el curso. Intenta de nuevo.',
    { method: 'DELETE' },
  )
}
