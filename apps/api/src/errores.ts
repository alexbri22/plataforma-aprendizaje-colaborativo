// Errores de dominio tipados: los servicios no conocen códigos de estado,
// solo señalan el fallo (docs/diseno-desarrollo-nucleo.md §2.3). La capa de
// rutas los traduce a la forma de respuesta de §3.1 vía manejadorErrores.

export type CodigoError =
  | 'validacion'
  | 'correo_duplicado'
  | 'credenciales_invalidas'
  | 'cuenta_desactivada'
  | 'sin_sesion'
  | 'no_autorizado'
  | 'clave_invalida'
  | 'ya_es_miembro'
  | 'inscripcion_cerrada'
  | 'actividad_no_encontrada'
  | 'accion_no_permitida'
  | 'fase_no_permite_accion'
  | 'sin_participantes'
  | 'usuario_no_encontrado'
  | 'organizador_unico'
  | 'periodo_no_encontrado'
  | 'periodo_traslapado'
  | 'sin_permiso'
  | 'fuera_de_plazo'
  | 'equipo_no_encontrado'
  | 'nombre_equipo_duplicado'
  | 'sin_equipos'
  | 'equipo_bajo_minimo'
  | 'miembro_no_asignable'
  | 'participante_requiere_equipo'
  | 'propuesta_sin_participantes'
  | 'funcion_con_datos'
  | 'equipo_lleno'
  | 'intercambio_invalido'
  | 'foto_invalida'
  | 'elemento_no_encontrado'
  | 'instrumento_no_encontrado'
  | 'instrumento_con_respuestas'
  | 'entrada_bitacora_no_encontrada'
  | 'comentario_no_encontrado'
  | 'recurso_no_encontrado'
  | 'archivo_invalido'
  | 'curso_no_encontrado'
  | 'leccion_no_encontrada'
  | 'recurso_en_uso'
  | 'curso_desactualizado'
  | 'curso_con_inscripciones'
  | 'leccion_no_disponible'
  | 'ruta_no_encontrada'
  | 'ruta_desactualizada'
  | 'curso_en_ruta'
  | 'solicitud_no_encontrada'
  | 'constancia_no_encontrada'
  | 'recurso_desactualizado'
  | 'propuesta_no_editable'
  | 'propuesta_no_eliminable'
  | 'revision_desactualizada'
  | 'limite_propuestas'
  | 'asignacion_no_encontrada'

export abstract class ErrorDominio extends Error {
  abstract readonly codigo: CodigoError
  abstract readonly status: number
  detallePorCampo?: Record<string, string>
  /** Datos para que el cliente ofrezca una salida (p. ej. abrir la actividad
   * en la que ya se está). */
  datos?: Record<string, string>
}

export class ErrorValidacion extends ErrorDominio {
  readonly codigo = 'validacion' as const
  readonly status = 400

  constructor(readonly detallePorCampo: Record<string, string>) {
    super('La petición no es válida.')
  }
}

export class ErrorCorreoDuplicado extends ErrorDominio {
  readonly codigo = 'correo_duplicado' as const
  readonly status = 409

  constructor() {
    super('Ya existe una cuenta con este correo.')
  }
}

export class ErrorCredencialesInvalidas extends ErrorDominio {
  readonly codigo = 'credenciales_invalidas' as const
  readonly status = 401

  constructor() {
    super('Correo o contraseña incorrectos.')
  }
}

export class ErrorCuentaDesactivada extends ErrorDominio {
  readonly codigo = 'cuenta_desactivada' as const
  readonly status = 401

  constructor() {
    super('Esta cuenta está desactivada.')
  }
}

export class ErrorSinSesion extends ErrorDominio {
  readonly codigo = 'sin_sesion' as const
  readonly status = 401

  constructor() {
    super('No hay una sesión activa.')
  }
}

// Sesión válida pero sin el tipo de cuenta que la acción exige (plano de
// cuenta, docs/diseno-desarrollo-general.md §7.1/§7.2). Se distingue de
// sin_sesion porque el actor sí está autenticado: es autorización, no
// autenticación.
export class ErrorNoAutorizado extends ErrorDominio {
  readonly codigo = 'no_autorizado' as const
  readonly status = 403

  constructor() {
    super('No tienes permiso para realizar esta acción.')
  }
}

// Misma respuesta tanto si la clave no corresponde a ninguna actividad como
// si corresponde a una que ya salió de inscripción (docs/diseno-desarrollo-nucleo.md
// §7.2: "deja de funcionar... y no se reactiva"). No distinguir ambos casos
// sigue el mismo criterio de 3.3 para no revelar de más.
export class ErrorClaveInvalida extends ErrorDominio {
  readonly codigo = 'clave_invalida' as const
  readonly status = 404

  constructor() {
    super('Esta clave no corresponde a ninguna actividad que admita unirse.')
  }
}

export class ErrorYaEsMiembro extends ErrorDominio {
  readonly codigo = 'ya_es_miembro' as const
  readonly status = 409

  // Con la actividad, el cliente ofrece abrirla. Quien la organiza recibe un
  // mensaje propio: no "ya estás", sino que la clave es para sus participantes.
  constructor(opciones: { organiza?: boolean; idActividad?: string } = {}) {
    super(
      opciones.organiza
        ? 'Eres quien organiza esta actividad: la clave es para tus participantes.'
        : 'Ya estás en esta actividad.',
    )
    if (opciones.idActividad) this.datos = { idActividad: opciones.idActividad }
  }
}

export class ErrorInscripcionCerrada extends ErrorDominio {
  readonly codigo = 'inscripcion_cerrada' as const
  readonly status = 409

  constructor() {
    super('La inscripción a esta actividad ya cerró. Pide a quien la organiza que te agregue.')
  }
}

// Mismo criterio que ErrorClaveInvalida: un actor sin membresía no debe
// poder distinguir entre que la actividad no existe y que no es suya
// (docs/diseno-desarrollo-nucleo.md §3.3).
export class ErrorActividadNoEncontrada extends ErrorDominio {
  readonly codigo = 'actividad_no_encontrada' as const
  readonly status = 404

  constructor() {
    super('No encontramos esta actividad, o no formas parte de ella.')
  }
}

// El actor es miembro pero su rol (o los permisos de su co-organización) no
// alcanzan para la acción (docs/diseno-desarrollo-nucleo.md §3.3, fila de
// 403).
export class ErrorAccionNoPermitida extends ErrorDominio {
  readonly codigo = 'accion_no_permitida' as const
  readonly status = 403

  constructor() {
    super('No tienes permiso para realizar esta acción en esta actividad.')
  }
}

// Condición temporal, no de permisos: la fase actual de la actividad no
// habilita la acción (docs/diseno-desarrollo-nucleo.md §3.3, fila de 409).
export class ErrorFaseNoPermiteAccion extends ErrorDominio {
  readonly codigo = 'fase_no_permite_accion' as const
  readonly status = 409

  constructor(mensaje: string) {
    super(mensaje)
  }
}

// Precondición de la transición Inscripción → Formación
// (docs/diseno-desarrollo-nucleo.md §7.4): "al menos un participante".
export class ErrorSinParticipantes extends ErrorDominio {
  readonly codigo = 'sin_participantes' as const
  readonly status = 422

  constructor() {
    super('No puedes cerrar la inscripción sin al menos un participante.')
  }
}

// Toda actividad tiene exactamente una membresía con rol de organizador
// (docs/diseno-desarrollo-general.md §4.6): promover al organizador mismo a
// co-organizador dejaría a la actividad sin uno.
export class ErrorOrganizadorUnico extends ErrorDominio {
  readonly codigo = 'organizador_unico' as const
  readonly status = 422

  constructor() {
    super('Quien organiza la actividad no puede convertirse en co-organizador.')
  }
}

// 404 aunque el actor sí sea miembro: el periodo no existe en esta actividad
// (o pertenece a otra, que para él es lo mismo).
export class ErrorPeriodoNoEncontrado extends ErrorDominio {
  readonly codigo = 'periodo_no_encontrado' as const
  readonly status = 404

  constructor() {
    super('No encontramos ese periodo en esta actividad.')
  }
}

// Dos periodos activos no pueden cubrir el mismo día: cada periodo es la
// ventana de un solo avance (docs/diseno-desarrollo-nucleo.md §9.2). Un
// periodo cancelado no cuenta, por eso puede reactivarse solo si su rango
// sigue libre.
export class ErrorPeriodoTraslapado extends ErrorDominio {
  readonly codigo = 'periodo_traslapado' as const
  readonly status = 422

  constructor(ordenExistente: number) {
    super(`Estas fechas se traslapan con el periodo ${ordenExistente}.`)
  }
}

export class ErrorSinPermiso extends ErrorDominio {
  readonly codigo = 'sin_permiso' as const
  readonly status = 403

  constructor(mensaje = 'No tienes permiso para hacer esto en esta actividad.') {
    super(mensaje)
  }
}

export class ErrorFueraDePlazo extends ErrorDominio {
  readonly codigo = 'fuera_de_plazo' as const
  readonly status = 409

  constructor(mensaje: string) {
    super(mensaje)
  }
}

export class ErrorUsuarioNoEncontrado extends ErrorDominio {
  readonly codigo = 'usuario_no_encontrado' as const
  readonly status = 404

  constructor() {
    super('No encontramos a esta persona.')
  }
}

// Mismo criterio que ErrorActividadNoEncontrada: quien no es miembro de la
// actividad del equipo no puede distinguir entre que el equipo no existe y que
// no es suyo (docs/diseno-desarrollo-nucleo.md §3.3).
export class ErrorEquipoNoEncontrado extends ErrorDominio {
  readonly codigo = 'equipo_no_encontrado' as const
  readonly status = 404

  constructor() {
    super('No encontramos este equipo, o no formas parte de su actividad.')
  }
}

// El nombre del equipo es único dentro de la actividad, sin distinguir
// mayúsculas (docs/diseno-desarrollo-general.md §4.4).
export class ErrorNombreEquipoDuplicado extends ErrorDominio {
  readonly codigo = 'nombre_equipo_duplicado' as const
  readonly status = 409

  constructor() {
    super('Ya existe un equipo con ese nombre en esta actividad.')
  }
}

// Precondición de la transición Formación → Desarrollo
// (docs/diseno-desarrollo-nucleo.md §7.4): sin equipos, el reparto automático
// no tiene destino.
export class ErrorSinEquipos extends ErrorDominio {
  readonly codigo = 'sin_equipos' as const
  readonly status = 422

  constructor() {
    super('No puedes cerrar la formación sin al menos un equipo.')
  }
}

// Piso fijo de TAMANO_MINIMO_EQUIPO (P-27 resuelta): a diferencia del mínimo
// que fija quien organiza (LimitesEquipo.minimo, opcional y solo
// advertencia), este nunca se puede saltar — ni dejando un equipo así desde
// antes, ni con el reparto automático de quienes quedan sin equipo.
export class ErrorEquipoBajoMinimo extends ErrorDominio {
  readonly codigo = 'equipo_bajo_minimo' as const
  readonly status = 422

  constructor() {
    super('No puedes cerrar la formación: todo equipo debe tener al menos 2 integrantes.')
  }
}

// La membresía que se quiere asignar no existe en la actividad, o está
// desactivada (una membresía desactivada pierde toda capacidad de acción,
// docs/diseno-desarrollo-general.md §6.3).
export class ErrorMiembroNoAsignable extends ErrorDominio {
  readonly codigo = 'miembro_no_asignable' as const
  readonly status = 422

  constructor() {
    super('Esa persona no es un miembro activo de la actividad.')
  }
}

// Todo participante pertenece a exactamente un equipo (general §4.6): se
// mueve a otro, no se deja sin ninguno.
export class ErrorParticipanteRequiereEquipo extends ErrorDominio {
  readonly codigo = 'participante_requiere_equipo' as const
  readonly status = 422

  constructor() {
    super('Un participante siempre pertenece a un equipo: muévelo a otro en lugar de retirarlo.')
  }
}

// La propuesta reparte a todos los participantes activos: sin ninguno no hay
// nada que proponer.
export class ErrorPropuestaSinParticipantes extends ErrorDominio {
  readonly codigo = 'propuesta_sin_participantes' as const
  readonly status = 422

  constructor() {
    super('No hay participantes activos entre quienes repartir una propuesta de equipos.')
  }
}

// A partir del desarrollo una función puede habilitarse, pero no deshabilitarse
// ni cambiar de modo si ya tiene datos (docs/diseno-desarrollo-general.md
// §6.2, P-17). El mensaje explica cuáles datos lo impiden.
export class ErrorFuncionConDatos extends ErrorDominio {
  readonly codigo = 'funcion_con_datos' as const
  readonly status = 422

  constructor(mensaje: string) {
    super(mensaje)
  }
}

// El máximo de integrantes por equipo se aplica a todos, también a quien
// organiza (docs/diseno-desarrollo-nucleo.md §8.8, P-27).
export class ErrorEquipoLleno extends ErrorDominio {
  readonly codigo = 'equipo_lleno' as const
  readonly status = 422

  constructor(maximo: number) {
    super(
      `Este equipo ya tiene el máximo de ${maximo} ${maximo === 1 ? 'integrante' : 'integrantes'}.`,
    )
  }
}

// Un intercambio necesita dos personas distintas, ambas con equipo y en
// equipos distintos: si no, no hay nada que intercambiar.
export class ErrorIntercambioInvalido extends ErrorDominio {
  readonly codigo = 'intercambio_invalido' as const
  readonly status = 422

  constructor() {
    super('Elige dos personas que estén en equipos distintos.')
  }
}

// Mismo criterio que ErrorEquipoNoEncontrado: un elemento que no existe y uno
// que pertenece al equipo de otra persona se responden igual
// (docs/diseno-desarrollo-nucleo.md §3.3).
export class ErrorElementoNoEncontrado extends ErrorDominio {
  readonly codigo = 'elemento_no_encontrado' as const
  readonly status = 404

  constructor() {
    super('No encontramos este elemento, o no formas parte de su equipo.')
  }
}

// Un instrumento que no existe o que es de otra actividad se responden igual
// (docs/diseno-desarrollo-nucleo.md §3.3).
export class ErrorInstrumentoNoEncontrado extends ErrorDominio {
  readonly codigo = 'instrumento_no_encontrado' as const
  readonly status = 404

  constructor() {
    super('No encontramos este instrumento.')
  }
}

// Un instrumento que ya tiene respuestas no se reemplaza ni cambia de
// formato (docs/diseno-desarrollo-nucleo.md §10.1): es la regla de P-17, por
// el mismo motivo.
export class ErrorInstrumentoConRespuestas extends ErrorDominio {
  readonly codigo = 'instrumento_con_respuestas' as const
  readonly status = 422

  constructor(mensaje: string) {
    super(mensaje)
  }
}

// Mismo criterio que ErrorElementoNoEncontrado: una entrada que no existe y
// una que pertenece a la bitácora de otra persona se responden igual
// (docs/diseno-desarrollo-nucleo.md §3.3, §9.3).
export class ErrorEntradaBitacoraNoEncontrada extends ErrorDominio {
  readonly codigo = 'entrada_bitacora_no_encontrada' as const
  readonly status = 404

  constructor() {
    super('No encontramos esta entrada, o no puedes verla.')
  }
}

// Mismo criterio: un comentario que no existe y uno que no escribió el
// actor se responden igual (docs/diseno-desarrollo-nucleo.md §3.3, §10.4).
export class ErrorComentarioNoEncontrado extends ErrorDominio {
  readonly codigo = 'comentario_no_encontrado' as const
  readonly status = 404

  constructor() {
    super('No encontramos este comentario, o no eres su autor.')
  }
}

// La foto no cumple el contrato (docs/diseno-desarrollo-nucleo.md §6.3):
// tipo no admitido, contenido que no corresponde al tipo declarado o tamaño
// fuera de límite. Es 400 y no 415 porque el cliente propio ya la reduce y
// convierte antes de subirla; llegar aquí es un cliente que no lo hizo.
export class ErrorFotoInvalida extends ErrorDominio {
  readonly codigo = 'foto_invalida' as const
  readonly status = 400

  constructor(mensaje: string) {
    super(mensaje)
  }
}

// Mismo 404 si el recurso no existe que si existe pero no está publicado: el
// público no debe poder distinguir un borrador de un id inventado.
export class ErrorRecursoNoEncontrado extends ErrorDominio {
  readonly codigo = 'recurso_no_encontrado' as const
  readonly status = 404

  constructor() {
    super('No encontramos este recurso.')
  }
}

// El archivo de un recurso no cumple el contrato
// (docs/diseno-desarrollo-formacion.md §6.2 y §10.3): tipo no admitido,
// contenido que no corresponde al tipo, tamaño fuera de límite o recurso de un
// tipo que no admite archivo.
export class ErrorArchivoInvalido extends ErrorDominio {
  readonly codigo = 'archivo_invalido' as const
  readonly status = 400

  constructor(mensaje: string) {
    super(mensaje)
  }
}

export class ErrorAsignacionNoEncontrada extends ErrorDominio {
  readonly codigo = 'asignacion_no_encontrada' as const
  readonly status = 404

  constructor() {
    super('Este curso ya no está asignado en la actividad.')
  }
}

export class ErrorCursoNoEncontrado extends ErrorDominio {
  readonly codigo = 'curso_no_encontrado' as const
  readonly status = 404

  constructor() {
    super('No encontramos este curso.')
  }
}

export class ErrorLeccionNoEncontrada extends ErrorDominio {
  readonly codigo = 'leccion_no_encontrada' as const
  readonly status = 404

  constructor() {
    super('No encontramos esta lección en el curso.')
  }
}

// Un recurso que forma parte de algún curso no se puede eliminar
// (docs/diseno-desarrollo-formacion.md, decisiones del incremento 2). El
// mensaje nombra los cursos para que el administrador sepa dónde quitarlo.
export class ErrorRecursoEnUso extends ErrorDominio {
  readonly codigo = 'recurso_en_uso' as const
  readonly status = 409

  constructor(readonly cursos: { idCurso: string; titulo: string }[]) {
    const nombres = cursos.map((c) => `«${c.titulo}»`).join(', ')
    super(
      `No se puede eliminar: este recurso forma parte de ${
        cursos.length === 1 ? 'el curso' : 'los cursos'
      } ${nombres}. Quítalo de ${cursos.length === 1 ? 'ese curso' : 'esos cursos'} primero, o retíralo.`,
    )
  }
}

// La ficha cambió desde que el editor la leyó: otro administrador guardó
// mientras tanto. Se rechaza en lugar de sobrescribir lo que guardó.
export class ErrorCursoDesactualizado extends ErrorDominio {
  readonly codigo = 'curso_desactualizado' as const
  readonly status = 409

  constructor() {
    super('Otro administrador modificó este curso mientras lo editabas.')
  }
}

// La solicitud de cambio de nombre ya no existe o ya no está pendiente: la
// persona la canceló, envió otra que la reemplazó, u otro administrador la
// resolvió primero (docs/diseno-desarrollo-nucleo.md §6.3).
export class ErrorSolicitudNoEncontrada extends ErrorDominio {
  readonly codigo = 'solicitud_no_encontrada' as const
  readonly status = 404

  constructor(mensaje = 'Esta solicitud ya no está pendiente.') {
    super(mensaje)
  }
}

// Un curso que alguien ya empezó no se elimina: se borraría su progreso y sus
// reflexiones. Se puede retirar (docs/diseno-desarrollo-formacion.md, nota del
// incremento 3).
export class ErrorCursoConInscripciones extends ErrorDominio {
  readonly codigo = 'curso_con_inscripciones' as const
  readonly status = 409

  constructor() {
    super('No se puede eliminar: hay personas que ya empezaron este curso. Puedes retirarlo.')
  }
}

// La lección usa un recurso que ya no está publicado: no se puede completar
// y tampoco cuenta para terminar el curso.
export class ErrorLeccionNoDisponible extends ErrorDominio {
  readonly codigo = 'leccion_no_disponible' as const
  readonly status = 409

  constructor() {
    super('Esta lección no está disponible por ahora.')
  }
}

export class ErrorRutaNoEncontrada extends ErrorDominio {
  readonly codigo = 'ruta_no_encontrada' as const
  readonly status = 404

  constructor() {
    super('No encontramos esta ruta de aprendizaje.')
  }
}

export class ErrorRutaDesactualizada extends ErrorDominio {
  readonly codigo = 'ruta_desactualizada' as const
  readonly status = 409

  constructor() {
    super('Otro administrador modificó esta ruta mientras la editabas.')
  }
}

// Mismo criterio que ErrorRecursoEnUso: un curso que forma parte de una ruta
// no se elimina, y el mensaje nombra las rutas para saber de dónde quitarlo.
export class ErrorCursoEnRuta extends ErrorDominio {
  readonly codigo = 'curso_en_ruta' as const
  readonly status = 409

  constructor(readonly rutas: { idRuta: string; titulo: string }[]) {
    const nombres = rutas.map((r) => `«${r.titulo}»`).join(', ')
    super(
      `No se puede eliminar: este curso forma parte de ${
        rutas.length === 1 ? 'la ruta' : 'las rutas'
      } ${nombres}. Quítalo de ${rutas.length === 1 ? 'esa ruta' : 'esas rutas'} primero, o retíralo.`,
    )
  }
}

// Mismo 404 para un folio mal escrito que para uno que no existe: la página
// de verificación no debe ayudar a adivinar folios (nota del incremento 5).
export class ErrorConstanciaNoEncontrada extends ErrorDominio {
  readonly codigo = 'constancia_no_encontrada' as const
  readonly status = 404

  constructor() {
    super('No encontramos una constancia con ese folio. Revisa que esté bien escrito.')
  }
}

// Mismo control de edición simultánea que en cursos (versionFicha): otra
// pestaña u otro administrador guardó el recurso mientras se editaba.
export class ErrorRecursoDesactualizado extends ErrorDominio {
  readonly codigo = 'recurso_desactualizado' as const
  readonly status = 409

  constructor() {
    super('Este recurso se modificó mientras lo editabas.')
  }
}

// Una propuesta en revisión está congelada, y una rechazada es definitiva
// (docs/diseno-desarrollo-formacion.md §6.3 y nota del incremento 6). Al
// administrador tampoco se le deja editar lo que un autor está preparando.
export class ErrorPropuestaNoEditable extends ErrorDominio {
  readonly codigo = 'propuesta_no_editable' as const
  readonly status = 409

  constructor(mensaje = 'Esta propuesta no se puede editar en su estado actual.') {
    super(mensaje)
  }
}

// El administrador no borra el trabajo de un autor: lo rechaza o lo retira.
// El autor no borra lo que está en revisión ni lo que ya se publicó.
export class ErrorPropuestaNoEliminable extends ErrorDominio {
  readonly codigo = 'propuesta_no_eliminable' as const
  readonly status = 409

  constructor(mensaje: string) {
    super(mensaje)
  }
}

// La propuesta cambió de estado mientras se decidía: el autor canceló el
// envío, u otro administrador decidió primero.
export class ErrorRevisionDesactualizada extends ErrorDominio {
  readonly codigo = 'revision_desactualizada' as const
  readonly status = 409

  constructor(mensaje = 'Esta propuesta cambió de estado mientras tanto. Vuelve a cargarla.') {
    super(mensaje)
  }
}

// Límites por persona: propuestas en revisión a la vez y propuestas abiertas.
export class ErrorLimitePropuestas extends ErrorDominio {
  readonly codigo = 'limite_propuestas' as const
  readonly status = 409

  constructor(mensaje: string) {
    super(mensaje)
  }
}
