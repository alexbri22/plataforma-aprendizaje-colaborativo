import { NivelEstudios } from '@prisma/client'
import { POR_PAGINA_ADMIN, POR_PAGINA_MAXIMA } from '@plataforma/shared'
import { ErrorValidacion } from '../../errores.js'

const VALORES_NIVEL_ESTUDIOS = new Set<string>(Object.values(NivelEstudios))

// apps/web/src/features/cuentas/PantallaRegistrarse.tsx envía la etiqueta
// visible ("Preparatoria o bachillerato"), no el valor del catálogo de
// docs/diseno-desarrollo-general.md §5.1 ("preparatoria_o_bachillerato").
// Sin un paquete de validación compartido (item 1, fuera de alcance de esta
// tarea) esta correspondencia queda duplicada aquí; moverla a
// packages/shared eliminaría el duplicado.
const ETIQUETA_A_NIVEL_ESTUDIOS: Record<string, NivelEstudios> = {
  primaria: NivelEstudios.primaria,
  secundaria: NivelEstudios.secundaria,
  'preparatoria o bachillerato': NivelEstudios.preparatoria_o_bachillerato,
  licenciatura: NivelEstudios.licenciatura,
  posgrado: NivelEstudios.posgrado,
  otro: NivelEstudios.otro,
}

function normalizarNivelEstudios(valor: unknown): NivelEstudios | undefined {
  if (typeof valor !== 'string') return undefined
  const clave = valor.trim().toLowerCase()
  if (VALORES_NIVEL_ESTUDIOS.has(clave)) return clave as NivelEstudios
  return ETIQUETA_A_NIVEL_ESTUDIOS[clave]
}

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function requerido(valor: unknown): string | undefined {
  if (typeof valor !== 'string') return undefined
  const limpio = valor.trim()
  return limpio.length > 0 ? limpio : undefined
}

export interface DatosRegistroValidados {
  nombre: string
  apellidoPaterno: string
  apellidoMaterno: string
  nivelEstudios: NivelEstudios
  institucionEducativa: string
  correo: string
  contrasena: string
}

// Registro y credenciales (docs/diseno-desarrollo-nucleo.md §6.2): longitud
// mínima de ocho caracteres, sin reglas de composición.
const LONGITUD_MINIMA_CONTRASENA = 8

export function validarDatosRegistro(cuerpo: unknown): DatosRegistroValidados {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  const detallePorCampo: Record<string, string> = {}

  const nombre = requerido(datos.nombre)
  if (!nombre) detallePorCampo.nombre = 'El nombre es requerido.'

  const apellidoPaterno = requerido(datos.apellidoPaterno)
  if (!apellidoPaterno) detallePorCampo.apellidoPaterno = 'El apellido paterno es requerido.'

  const apellidoMaterno = requerido(datos.apellidoMaterno)
  if (!apellidoMaterno) detallePorCampo.apellidoMaterno = 'El apellido materno es requerido.'

  const nivelEstudios = normalizarNivelEstudios(datos.nivelEstudios)
  if (!nivelEstudios) detallePorCampo.nivelEstudios = 'Selecciona un nivel de estudios válido.'

  const institucionEducativa = requerido(datos.institucionEducativa)
  if (!institucionEducativa) {
    detallePorCampo.institucionEducativa = 'La institución educativa es requerida.'
  }

  const correo = requerido(datos.correo)
  if (!correo || !CORREO_RE.test(correo)) {
    detallePorCampo.correo = 'Ingresa un correo válido.'
  }

  const contrasena = typeof datos.contrasena === 'string' ? datos.contrasena : ''
  if (contrasena.length < LONGITUD_MINIMA_CONTRASENA) {
    detallePorCampo.contrasena = 'La contraseña debe tener al menos 8 caracteres.'
  }

  if (Object.keys(detallePorCampo).length > 0) {
    throw new ErrorValidacion(detallePorCampo)
  }

  return {
    nombre: nombre as string,
    apellidoPaterno: apellidoPaterno as string,
    apellidoMaterno: apellidoMaterno as string,
    nivelEstudios: nivelEstudios as NivelEstudios,
    institucionEducativa: institucionEducativa as string,
    correo: correo as string,
    contrasena,
  }
}

export interface CredencialesValidadas {
  correo: string
  contrasena: string
}

export function validarCredenciales(cuerpo: unknown): CredencialesValidadas {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  const detallePorCampo: Record<string, string> = {}

  const correo = requerido(datos.correo)
  if (!correo) detallePorCampo.correo = 'El correo es requerido.'

  const contrasena = typeof datos.contrasena === 'string' ? datos.contrasena : ''
  if (!contrasena) detallePorCampo.contrasena = 'La contraseña es requerida.'

  if (Object.keys(detallePorCampo).length > 0) {
    throw new ErrorValidacion(detallePorCampo)
  }

  return { correo: correo as string, contrasena }
}

export interface NuevaContrasenaValidada {
  contrasena: string
}

// Restablecimiento de contraseña por el administrador (docs/diseno-desarrollo-nucleo.md
// §6.5, POST /api/admin/usuarios/{id}/contrasena). Aplica la misma regla de
// longitud mínima del registro (§6.2): ocho caracteres, sin reglas de
// composición.
export function validarNuevaContrasena(cuerpo: unknown): NuevaContrasenaValidada {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>

  const contrasena = typeof datos.contrasena === 'string' ? datos.contrasena : ''
  if (contrasena.length < LONGITUD_MINIMA_CONTRASENA) {
    throw new ErrorValidacion({
      contrasena: 'La contraseña debe tener al menos 8 caracteres.',
    })
  }

  return { contrasena }
}

export interface DatosPerfilValidados {
  nombre: string
  apellidoPaterno: string
  apellidoMaterno: string
}

export interface CambioContrasenaValidado {
  contrasenaActual: string
  contrasenaNueva: string
}

export type ActualizacionPerfilValidada =
  | { tipo: 'datos'; datos: DatosPerfilValidados }
  | { tipo: 'contrasena'; cambio: CambioContrasenaValidado }
  | { tipo: 'visibilidad'; correoPublico: boolean }

const CAMPOS_DATOS = ['nombre', 'apellidoPaterno', 'apellidoMaterno'] as const
const CAMPOS_CONTRASENA = ['contrasenaActual', 'contrasenaNueva'] as const

// PATCH /api/usuarios/yo hace tres cosas distintas según lo que traiga el
// cuerpo (docs/diseno-desarrollo-nucleo.md §6.5: edita nombre y apellidos,
// cambia la contraseña o cambia la visibilidad del correo). Son excluyentes:
// un cuerpo con campos de más de una se rechaza entero, porque aplicar solo
// una parte y responder éxito sería mentirle al cliente sobre la otra.
export function validarActualizacionPerfil(cuerpo: unknown): ActualizacionPerfilValidada {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  const detallePorCampo: Record<string, string> = {}

  const traeDatos = CAMPOS_DATOS.some((campo) => campo in datos)
  const traeContrasena = CAMPOS_CONTRASENA.some((campo) => campo in datos)
  const traeVisibilidad = 'correoPublico' in datos
  if ([traeDatos, traeContrasena, traeVisibilidad].filter(Boolean).length > 1) {
    throw new ErrorValidacion({
      cuerpo:
        'Edita tus datos, cambia la contraseña o la visibilidad del correo, una cosa por petición.',
    })
  }

  if (traeVisibilidad) {
    if (typeof datos.correoPublico !== 'boolean') {
      throw new ErrorValidacion({ correoPublico: 'Indica si tu correo es público o privado.' })
    }
    return { tipo: 'visibilidad', correoPublico: datos.correoPublico }
  }

  if (traeContrasena) {
    const contrasenaActual =
      typeof datos.contrasenaActual === 'string' ? datos.contrasenaActual : ''
    if (!contrasenaActual) detallePorCampo.contrasenaActual = 'Escribe tu contraseña actual.'

    const contrasenaNueva = typeof datos.contrasenaNueva === 'string' ? datos.contrasenaNueva : ''
    if (contrasenaNueva.length < LONGITUD_MINIMA_CONTRASENA) {
      detallePorCampo.contrasenaNueva = 'La contraseña debe tener al menos 8 caracteres.'
    } else if (contrasenaNueva === contrasenaActual) {
      detallePorCampo.contrasenaNueva = 'La contraseña nueva debe ser distinta de la actual.'
    }

    if (Object.keys(detallePorCampo).length > 0) throw new ErrorValidacion(detallePorCampo)
    return { tipo: 'contrasena', cambio: { contrasenaActual, contrasenaNueva } }
  }

  return { tipo: 'datos', datos: validarDatosPerfil(datos) }
}

/** Nombre y apellidos: los de una edición directa (administrador) y los de una
 * solicitud de cambio de nombre (docs/diseno-desarrollo-nucleo.md §6.3). */
export function validarDatosPerfil(cuerpo: unknown): DatosPerfilValidados {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  const detallePorCampo: Record<string, string> = {}

  const nombre = requerido(datos.nombre)
  if (!nombre) detallePorCampo.nombre = 'El nombre es requerido.'

  const apellidoPaterno = requerido(datos.apellidoPaterno)
  if (!apellidoPaterno) detallePorCampo.apellidoPaterno = 'El apellido paterno es requerido.'

  const apellidoMaterno = requerido(datos.apellidoMaterno)
  if (!apellidoMaterno) detallePorCampo.apellidoMaterno = 'El apellido materno es requerido.'

  if (Object.keys(detallePorCampo).length > 0) throw new ErrorValidacion(detallePorCampo)

  return {
    nombre: nombre as string,
    apellidoPaterno: apellidoPaterno as string,
    apellidoMaterno: apellidoMaterno as string,
  }
}

const ESTADOS_SOLICITUD = new Set(['pendiente', 'aprobada', 'rechazada'])

/** El estado con el que la persona ve la solicitud que quiere descartar. */
export function validarEstadoSolicitud(valor: unknown): 'pendiente' | 'aprobada' | 'rechazada' {
  if (typeof valor !== 'string' || !ESTADOS_SOLICITUD.has(valor)) {
    throw new ErrorValidacion({ estado: 'Indica el estado de la solicitud que quieres quitar.' })
  }
  return valor as 'pendiente' | 'aprobada' | 'rechazada'
}

export const MAX_MOTIVO_RECHAZO = 500

/** El motivo al rechazar una solicitud de cambio de nombre es opcional; vacío
 * equivale a no darlo. */
export function validarRechazoSolicitud(cuerpo: unknown): { motivo: string | null } {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  if (datos.motivo !== undefined && datos.motivo !== null && typeof datos.motivo !== 'string') {
    throw new ErrorValidacion({ motivo: 'El motivo debe ser texto.' })
  }
  const motivo = typeof datos.motivo === 'string' ? datos.motivo.trim() : ''
  if (motivo.length > MAX_MOTIVO_RECHAZO) {
    throw new ErrorValidacion({
      motivo: `El motivo no puede pasar de ${MAX_MOTIVO_RECHAZO} caracteres.`,
    })
  }
  return { motivo: motivo || null }
}

/** PATCH /api/admin/usuarios/:id (ADM-02): solo el estado de la cuenta. */
export function validarEstadoCuenta(cuerpo: unknown): { estadoCuenta: 'activa' | 'desactivada' } {
  const datos = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>
  if (datos.estadoCuenta !== 'activa' && datos.estadoCuenta !== 'desactivada') {
    throw new ErrorValidacion({ estadoCuenta: 'El estado debe ser «activa» o «desactivada».' })
  }
  return { estadoCuenta: datos.estadoCuenta }
}

// Listados del panel de administración: ?pagina, ?porPagina, ?q y ?estado.
// Mismo contrato que los listados de Formación: una página posterior a la
// última no es error, devuelve la lista vacía con el total.

function enteroPositivo(valor: unknown): number | undefined {
  if (typeof valor !== 'string' || !/^\d+$/.test(valor)) return undefined
  const n = Number(valor)
  return n >= 1 ? n : undefined
}

export function validarPaginacionAdmin(query: Record<string, unknown>): {
  pagina: number
  porPagina: number
} {
  const detalle: Record<string, string> = {}
  let pagina = 1
  let porPagina = POR_PAGINA_ADMIN
  if (query.pagina !== undefined) {
    const n = enteroPositivo(query.pagina)
    if (n === undefined) detalle.pagina = 'La página debe ser un entero mayor o igual a 1.'
    else pagina = n
  }
  if (query.porPagina !== undefined) {
    const n = enteroPositivo(query.porPagina)
    if (n === undefined || n > POR_PAGINA_MAXIMA) {
      detalle.porPagina = `porPagina debe ser un entero entre 1 y ${POR_PAGINA_MAXIMA}.`
    } else porPagina = n
  }
  if (Object.keys(detalle).length > 0) throw new ErrorValidacion(detalle)
  return { pagina, porPagina }
}

export function validarFiltrosUsuarios(query: Record<string, unknown>): {
  texto?: string
  estadoCuenta?: 'activa' | 'desactivada'
} {
  const filtros: { texto?: string; estadoCuenta?: 'activa' | 'desactivada' } = {}
  if (typeof query.q === 'string' && query.q.trim()) filtros.texto = query.q.trim().slice(0, 100)
  const { estado } = query
  if (estado !== undefined && estado !== '') {
    if (estado !== 'activa' && estado !== 'desactivada') {
      throw new ErrorValidacion({ estado: 'El estado debe ser «activa» o «desactivada».' })
    }
    filtros.estadoCuenta = estado
  }
  return filtros
}
