/** Las ayudas de primera vez: la guía de inicio y el "?" de cada pantalla.
 * Cada "?" se muestra solo una vez por persona; la guía de inicio, en cambio,
 * aparece en cada sesión hasta que la persona elige no volver a verla, y es
 * eso lo que se marca. El servidor lo recuerda para que no se repitan en otro
 * dispositivo. ('guia-inicio' reemplazó a 'bienvenida', que solo salía la
 * primera vez: las filas viejas se ignoran.) */
export const IDS_PISTA = [
  'guia-inicio',
  'resumen',
  'planificar',
  'inscripcion',
  'conformacion',
  'operacion',
  'equipos',
  'metas',
  'planeacion',
  'avances',
  'materiales',
  'producto',
  'bitacora',
  'reconocer',
] as const

export type IdPista = (typeof IDS_PISTA)[number]

export function esIdPista(valor: unknown): valor is IdPista {
  return typeof valor === 'string' && (IDS_PISTA as readonly string[]).includes(valor)
}
