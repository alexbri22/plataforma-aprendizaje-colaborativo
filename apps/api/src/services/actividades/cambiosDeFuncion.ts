import type { Prisma } from '@prisma/client'
import {
  ELEMENTOS_ESPACIO_EQUIPO,
  NOMBRE_ELEMENTO_CON_CALENDARIO,
  parsearEstadoEspacioEquipo,
  type ElementoEspacioEquipo,
  type FuncionSeguimiento,
} from '@plataforma/shared'

// Regla de modificación de general §6.2 (P-17): "durante configuración,
// inscripción y formación de equipos, el estado de cualquier función puede
// cambiarse libremente. A partir del desarrollo, una función puede habilitarse
// pero no deshabilitarse ni cambiar de modo si ya existen datos asociados a
// ella". Aquí vive esa condición; la fase la decide la función de autorización
// (acción ajustar_funciones).

// Una función deshabilitada no tiene nada que perder al habilitarse.
function estaHabilitada(funcion: FuncionSeguimiento, estado: string): boolean {
  if (funcion === 'espacio_equipo') {
    const espacio = parsearEstadoEspacioEquipo(estado)
    // Un valor ilegible se trata como habilitado: es lo conservador.
    return espacio === null || ELEMENTOS_ESPACIO_EQUIPO.some((e) => espacio[e] !== 'deshabilitado')
  }
  return estado !== 'deshabilitada' && estado !== 'deshabilitado'
}

// espacio_equipo agrupa cinco elementos y cada uno se juzga por separado
// (revisión del 30 nov): habilitar uno, o pasarlo entre opcional y
// obligatorio, no pierde nada; solo deshabilitar uno que ya tiene contenido
// lo ocultaría. Devuelve los elementos que el cambio deshabilitaría teniendo
// contenido, o null si el estado no se puede leer.
function elementosQueSeBloquean(
  anterior: string,
  nuevo: string,
  elementosConDatos: ReadonlySet<string>,
): ElementoEspacioEquipo[] | null {
  const antes = parsearEstadoEspacioEquipo(anterior)
  const despues = parsearEstadoEspacioEquipo(nuevo)
  if (!antes || !despues) return null
  return ELEMENTOS_ESPACIO_EQUIPO.filter(
    (e) =>
      antes[e] !== 'deshabilitado' && despues[e] === 'deshabilitado' && elementosConDatos.has(e),
  )
}

export type EvaluacionCambio = { permitido: true } | { permitido: false; motivo: string }

/** `motivoDatos` es null si la función no tiene datos en la actividad, o el
 * motivo, listo para mostrarse, si los tiene. `elementosConDatos`, solo para
 * espacio_equipo: qué elementos tienen contenido. */
export function evaluarCambioEnCurso(
  funcion: FuncionSeguimiento,
  anterior: string | null,
  nuevo: string,
  motivoDatos: string | null,
  elementosConDatos: ReadonlySet<string> = new Set(),
): EvaluacionCambio {
  if (anterior === nuevo) return { permitido: true }
  if (anterior === null || !estaHabilitada(funcion, anterior)) return { permitido: true }
  if (funcion === 'espacio_equipo') {
    const bloqueados = elementosQueSeBloquean(anterior, nuevo, elementosConDatos)
    if (bloqueados !== null) {
      if (bloqueados.length === 0) return { permitido: true }
      const nombres = bloqueados.map((e) => NOMBRE_ELEMENTO_CON_CALENDARIO[e]).join(', ')
      return {
        permitido: false,
        motivo:
          bloqueados.length === 1
            ? `${nombres} ya tiene contenido: no puede deshabilitarse.`
            : `${nombres} ya tienen contenido: no pueden deshabilitarse.`,
      }
    }
  }
  // Cambiar entre guiada y libre no pierde nada: cada entrada conserva el
  // formato con que se escribió (nucleo §9.3).
  if (funcion === 'bitacora_individual' && estaHabilitada(funcion, nuevo)) {
    return { permitido: true }
  }
  if (motivoDatos === null) return { permitido: true }
  return { permitido: false, motivo: motivoDatos }
}

type ComprobadorDeDatos = (
  tx: Prisma.TransactionClient,
  idActividad: string,
) => Promise<string | null>

const SIN_DATOS_POSIBLES: ComprobadorDeDatos = async () => null

// Un comprobador por función, dueño de saber si esa función ya tiene datos en
// la actividad. Están todas listadas a propósito (lo verifica una prueba): al
// implementar el módulo dueño de una función, su comprobador debe reemplazar
// al de aquí, que solo es correcto mientras ese módulo no exista. Cada módulo
// consulta lo suyo; ninguno lee tablas ajenas (general §3.4).
//
// Este archivo es de Actividades, pero el comprobador de una función es del
// módulo dueño de esa función (Seguimiento, Insignias...), que depende de
// Actividades (nucleo §1.2) y no al revés: importarlo aquí arriba crearía un
// ciclo (Actividades → cambiosDeFuncion → Seguimiento → Actividades). Por eso
// el módulo dueño lo sustituye con registrarComprobadorDeDatos al cargarse, en
// vez de que este archivo lo importe.
export const COMPROBADORES_DE_DATOS: Record<FuncionSeguimiento, ComprobadorDeDatos> = {
  // En desarrollo y cierre la formación ya se cerró: sus equipos son los datos
  // y cambiar su estado ya no significaría nada.
  formacion_equipos: async () =>
    'La formación de equipos ya se cerró: su configuración no puede cambiar.',
  // Pendiente del módulo de Insignias, cuyas tablas no se leen desde aquí.
  // Mientras tanto se asume que puede haber otorgamientos: solo puede
  // habilitarse. Su responsable debe sustituirlo con registrarComprobadorDeDatos.
  insignias: async () =>
    'Esta función puede tener reconocimientos otorgados: solo puede habilitarse, no deshabilitarse ni cambiar de modo.',
  // Los módulos dueños de estas funciones aún no existen, así que todavía no
  // puede haber datos.
  calificacion: SIN_DATOS_POSIBLES,
  // Sustituido por services/seguimiento/elementos.service.ts al cargarse
  // (nucleo §9.1), ahora que ese módulo existe.
  espacio_equipo: SIN_DATOS_POSIBLES,
  // Sustituido por services/seguimiento/bitacora.service.ts al cargarse
  // (nucleo §9.3, P-17), ahora que ese módulo existe.
  bitacora_individual: SIN_DATOS_POSIBLES,
}

type ComprobadorDeElementos = (
  tx: Prisma.TransactionClient,
  idActividad: string,
) => Promise<Set<ElementoEspacioEquipo>>

// Qué elementos del espacio de equipo tienen contenido. Lo sustituye
// Seguimiento al cargarse, por el mismo motivo que los comprobadores de
// arriba.
let elementosConDatos: ComprobadorDeElementos = async () => new Set()

export function registrarComprobadorDeElementos(comprobador: ComprobadorDeElementos): void {
  elementosConDatos = comprobador
}

export function elementosEspacioConDatos(
  tx: Prisma.TransactionClient,
  idActividad: string,
): Promise<Set<ElementoEspacioEquipo>> {
  return elementosConDatos(tx, idActividad)
}

/** Permite que el módulo dueño de una función sustituya su comprobador sin
 * que este archivo tenga que importarlo (ver el porqué arriba). Se llama una
 * sola vez, como efecto de cargar el módulo del archivo de rutas correspondiente. */
export function registrarComprobadorDeDatos(
  funcion: FuncionSeguimiento,
  comprobador: ComprobadorDeDatos,
): void {
  COMPROBADORES_DE_DATOS[funcion] = comprobador
}
