import {
  LIMITE_MAXIMO_TAMANO_EQUIPO,
  TAMANO_MINIMO_EQUIPO,
  ELEMENTOS_ESPACIO_EQUIPO,
  ESTADOS_ELEMENTO_ESPACIO_EQUIPO,
  ESTADOS_POR_FUNCION,
  FUNCIONES_SEGUIMIENTO,
  PERMISOS_COORGANIZADOR,
  serializarEstadoEspacioEquipo,
  type EstadoEspacioEquipo,
  type FuncionSeguimiento,
  type PermisoCoorganizador,
} from '@plataforma/shared'
import { ErrorValidacion } from '../../errores.js'
import { parsearFechaCalendario as fecha } from '../../utilidades/fechas.js'

// Mock manual sin paquete de validación compartido todavía (ver la nota en
// services/cuentas/validacion.ts, sigue fuera de alcance de esta tarea).

function requerido(valor: unknown): string | undefined {
  if (typeof valor !== 'string') return undefined
  const limpio = valor.trim()
  return limpio.length > 0 ? limpio : undefined
}

function enteroPositivo(valor: unknown): number | undefined {
  const numero = typeof valor === 'number' ? valor : Number(valor)
  if (!Number.isFinite(numero) || !Number.isInteger(numero) || numero <= 0) return undefined
  return numero
}

export interface DatosCrearActividadValidados {
  nombre: string
  objetivo: string
  informacionGeneral: string
  // Las fechas, los días para reconocer y los equipos esperados ya no se
  // piden al crear (propuesta del 21 nov: se ajustan en Planeación). Si no
  // llegan, el servicio pone los valores por defecto.
  fechaInicio?: Date
  fechaTermino?: Date
  fechaLimiteInscripcion?: Date
  plazoCierreDias?: number
  numeroEquiposEsperado?: number
}

// Nombre, objetivo e información general son obligatorios al crear: es lo
// que leen los participantes. Lo demás nace con valores por defecto, aunque
// se acepta si llega (con las mismas reglas de orden entre fechas que al
// editarlas). `tipoActividadPercibida` es telemetría de producto fuera del
// diccionario de datos (ver el comentario en
// apps/web/src/features/actividades/actividades.api.ts): se acepta si llega,
// pero no se valida ni se persiste.
export function validarDatosCrearActividad(cuerpo: unknown): DatosCrearActividadValidados {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  const detallePorCampo: Record<string, string> = {}

  const descripcion = validarDescripcion(datos, true, detallePorCampo)
  const opcionales = validarCamposDePlaneacion(datos, detallePorCampo)

  const { fechaInicio, fechaTermino, fechaLimiteInscripcion } = opcionales
  if (fechaInicio && fechaTermino && fechaTermino <= fechaInicio) {
    detallePorCampo.fechaTermino ??= 'Debe ser posterior a la fecha de inicio.'
  }
  if (fechaTermino && fechaLimiteInscripcion && fechaLimiteInscripcion >= fechaTermino) {
    detallePorCampo.fechaLimiteInscripcion ??= 'Debe ser anterior a la fecha de término.'
  }

  if (Object.keys(detallePorCampo).length > 0) {
    throw new ErrorValidacion(detallePorCampo)
  }

  return {
    nombre: descripcion.nombre as string,
    objetivo: descripcion.objetivo as string,
    informacionGeneral: descripcion.informacionGeneral as string,
    ...opcionales,
  }
}

const MENSAJES_DESCRIPCION = {
  nombre: 'El nombre es requerido.',
  objetivo: 'El objetivo es requerido.',
  informacionGeneral: 'La información general es requerida.',
} as const

// Al crear, los tres campos son obligatorios; al editar, solo se validan los
// que llegan (y no pueden llegar vacíos).
function validarDescripcion(
  datos: Record<string, unknown>,
  obligatorios: boolean,
  detallePorCampo: Record<string, string>,
): Partial<Record<keyof typeof MENSAJES_DESCRIPCION, string>> {
  const resultado: Partial<Record<keyof typeof MENSAJES_DESCRIPCION, string>> = {}
  for (const campo of Object.keys(MENSAJES_DESCRIPCION) as (keyof typeof MENSAJES_DESCRIPCION)[]) {
    if (!obligatorios && datos[campo] === undefined) continue
    const valor = requerido(datos[campo])
    if (valor) resultado[campo] = valor
    else detallePorCampo[campo] = MENSAJES_DESCRIPCION[campo]
  }
  return resultado
}

interface CamposDePlaneacion {
  fechaInicio?: Date
  fechaTermino?: Date
  fechaLimiteInscripcion?: Date
  plazoCierreDias?: number
  numeroEquiposEsperado?: number
}

// Fechas y enteros de Planeación: solo los que llegan, cada uno con su
// formato. El orden entre fechas y lo que puede moverse en cada fase lo
// decide quien llama (validarCambioDeFechas de shared, al editar).
function validarCamposDePlaneacion(
  datos: Record<string, unknown>,
  detallePorCampo: Record<string, string>,
): CamposDePlaneacion {
  const resultado: CamposDePlaneacion = {}
  for (const campo of ['fechaInicio', 'fechaTermino', 'fechaLimiteInscripcion'] as const) {
    if (datos[campo] === undefined) continue
    const valor = fecha(datos[campo])
    if (valor) resultado[campo] = valor
    else detallePorCampo[campo] = 'Debe ser una fecha válida (AAAA-MM-DD).'
  }

  if (datos.plazoCierreDias !== undefined) {
    const valor = enteroPositivo(datos.plazoCierreDias)
    if (valor) resultado.plazoCierreDias = valor
    else
      detallePorCampo.plazoCierreDias =
        'Los días para reconocer deben ser un número entero mayor a cero.'
  }
  if (datos.numeroEquiposEsperado !== undefined) {
    const valor = enteroPositivo(datos.numeroEquiposEsperado)
    if (valor) resultado.numeroEquiposEsperado = valor
    else
      detallePorCampo.numeroEquiposEsperado =
        'Los equipos esperados deben ser un número entero mayor a cero.'
  }
  return resultado
}

export interface CambiosActividad extends CamposDePlaneacion {
  nombre?: string
  objetivo?: string
  informacionGeneral?: string
}

// PATCH /api/actividades/{id}: la descripción (pestaña Descripción) o las
// fechas y equipos esperados (Planeación). Solo los campos que llegan; debe
// llegar al menos uno.
export function validarDatosEditarActividad(cuerpo: unknown): CambiosActividad {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  const detallePorCampo: Record<string, string> = {}
  const cambios: CambiosActividad = {
    ...validarDescripcion(datos, false, detallePorCampo),
    ...validarCamposDePlaneacion(datos, detallePorCampo),
  }

  if (Object.keys(detallePorCampo).length > 0) throw new ErrorValidacion(detallePorCampo)
  if (Object.keys(cambios).length === 0) {
    throw new ErrorValidacion({ cuerpo: 'Indica al menos un campo que cambiar.' })
  }
  return cambios
}

// Valida que el parámetro de ruta :funcion sea uno de los valores del
// catálogo (@plataforma/shared, docs/diseno-desarrollo-general.md §6.2).
export function validarFuncion(valor: unknown): FuncionSeguimiento {
  if (typeof valor === 'string' && (FUNCIONES_SEGUIMIENTO as readonly string[]).includes(valor)) {
    return valor as FuncionSeguimiento
  }
  throw new ErrorValidacion({ funcion: 'Esta función de seguimiento no existe.' })
}

function esEstadoElementoValido(
  valor: unknown,
): valor is EstadoEspacioEquipo[keyof EstadoEspacioEquipo] {
  return (
    typeof valor === 'string' &&
    (ESTADOS_ELEMENTO_ESPACIO_EQUIPO as readonly string[]).includes(valor)
  )
}

// PUT /api/actividades/{id}/configuracion/{funcion}: el cuerpo depende de la
// función. espacio_equipo trae los tres sub-estados por separado (más
// legible para el cliente que enviar el JSON ya serializado); el resto trae
// un solo campo `estado` con uno de sus valores válidos
// (docs/diseno-desarrollo-nucleo.md §4.4, "un mismo esquema... valida en el
// cliente... y en el servidor").
export function validarDatosConfigurarFuncion(
  funcion: FuncionSeguimiento,
  cuerpo: unknown,
): string {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>

  if (funcion === 'espacio_equipo') {
    const detallePorCampo: Record<string, string> = {}
    const estado = {} as Record<(typeof ELEMENTOS_ESPACIO_EQUIPO)[number], string>

    for (const elemento of ELEMENTOS_ESPACIO_EQUIPO) {
      if (esEstadoElementoValido(datos[elemento])) {
        estado[elemento] = datos[elemento] as string
      } else {
        detallePorCampo[elemento] =
          `Debe ser uno de: ${ESTADOS_ELEMENTO_ESPACIO_EQUIPO.join(', ')}.`
      }
    }

    if (Object.keys(detallePorCampo).length > 0) throw new ErrorValidacion(detallePorCampo)
    return serializarEstadoEspacioEquipo(estado as EstadoEspacioEquipo)
  }

  const estadosValidos = ESTADOS_POR_FUNCION[funcion]
  const estado = datos.estado
  if (typeof estado === 'string' && (estadosValidos as readonly string[]).includes(estado)) {
    return estado
  }

  throw new ErrorValidacion({
    estado: `Debe ser uno de: ${estadosValidos.join(', ')}.`,
  })
}

export interface DatosAgregarCoorganizador {
  permisos?: PermisoCoorganizador[]
}

// PUT /api/actividades/{id}/coorganizadores/{idUsuario}: `permisos` es
// opcional — si no llega, el servicio aplica el conjunto por defecto de
// docs/diseno-desarrollo-general.md §7.3.
export function validarDatosAgregarCoorganizador(cuerpo: unknown): DatosAgregarCoorganizador {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  if (datos.permisos === undefined) return {}

  if (
    !Array.isArray(datos.permisos) ||
    !datos.permisos.every(
      (permiso) =>
        typeof permiso === 'string' &&
        (PERMISOS_COORGANIZADOR as readonly string[]).includes(permiso),
    )
  ) {
    throw new ErrorValidacion({
      permisos: `Debe ser un arreglo de valores entre: ${PERMISOS_COORGANIZADOR.join(', ')}.`,
    })
  }

  return { permisos: datos.permisos as PermisoCoorganizador[] }
}

// PUT /formacion/limites: tamaño mínimo y máximo de un equipo, o null para
// quitar el límite; el que no llega se conserva. Debe llegar al menos uno.
// El máximo sigue aceptando cualquier entero desde 1 (bajarlo por debajo de
// un equipo ya formado es válido: lo deja lleno sin desarmarlo, nucleo §8.8).
// El mínimo no: por debajo de TAMANO_MINIMO_EQUIPO no tiene efecto, porque
// ese piso rige siempre (P-27 resuelta), así que configurarlo más bajo solo
// confundiría sin cambiar nada.
export interface CambiosLimitesEquipo {
  minimo?: number | null
  maximo?: number | null
}

export function validarDatosLimitesEquipo(cuerpo: unknown): CambiosLimitesEquipo {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  const detallePorCampo: Record<string, string> = {}
  const cambios: CambiosLimitesEquipo = {}
  const piso: Record<'minimo' | 'maximo', number> = { minimo: TAMANO_MINIMO_EQUIPO, maximo: 1 }

  for (const campo of ['minimo', 'maximo'] as const) {
    const valor = datos[campo]
    if (valor === undefined) continue
    if (valor === null) {
      cambios[campo] = null
    } else if (
      typeof valor === 'number' &&
      Number.isInteger(valor) &&
      valor >= piso[campo] &&
      valor <= LIMITE_MAXIMO_TAMANO_EQUIPO
    ) {
      cambios[campo] = valor
    } else {
      detallePorCampo[campo] =
        `Debe ser un entero de ${piso[campo]} a ${LIMITE_MAXIMO_TAMANO_EQUIPO}, o vacío para no limitar.`
    }
  }

  if (Object.keys(detallePorCampo).length > 0) throw new ErrorValidacion(detallePorCampo)
  if (Object.keys(cambios).length === 0) {
    throw new ErrorValidacion({ cuerpo: 'Indica al menos un cambio: minimo o maximo.' })
  }
  return cambios
}
