import {
  validarContenidoBitacora,
  validarEnlaceBitacora,
  validarRespuestasBitacora,
  type ContenidoBitacora,
  type FormatoBitacora,
} from '@plataforma/shared'

// El borrador de una entrada tiene la forma de su formato (nucleo §9.3):
// respuestas por pregunta si es guiada, texto si es libre, un enlace si es
// de enlace.

export function borradorVacio(formato: FormatoBitacora): ContenidoBitacora {
  if (formato === 'guiada') return { respuestas: {} }
  return formato === 'enlace' ? { enlace: '' } : { contenido: '' }
}

export function borradorSinTexto(borrador: ContenidoBitacora): boolean {
  if ('respuestas' in borrador) {
    return !Object.values(borrador.respuestas).some((texto) => texto?.trim())
  }
  return 'enlace' in borrador ? !borrador.enlace.trim() : !borrador.contenido.trim()
}

// La misma validación que el servidor, según el formato del borrador.
export function validarBorrador(
  borrador: ContenidoBitacora,
): ContenidoBitacora | { errores: Record<string, string> } {
  if ('respuestas' in borrador) return validarRespuestasBitacora(borrador.respuestas)
  return 'enlace' in borrador
    ? validarEnlaceBitacora(borrador.enlace)
    : validarContenidoBitacora(borrador.contenido)
}
