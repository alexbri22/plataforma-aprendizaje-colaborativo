import { useState } from 'react'
import { rebanar } from '../../components/ui'

/**
 * Paginación en la pantalla para listas que ya llegan completas porque otras
 * partes las necesitan enteras (Mi formación alimenta el avance de las rutas,
 * por ejemplo) o porque ya están acotadas por la API. `pagina` cuenta desde 0,
 * como `Paginacion`. Si la lista se encoge y la página ya no existe, se
 * muestra la última (ver `rebanar`).
 */
export function usePaginaLocal<T>(elementos: readonly T[], tamano: number) {
  const [pagina, setPagina] = useState(0)
  const { visibles, pagina: actual } = rebanar(elementos, pagina, tamano)
  return { visibles, pagina: actual, setPagina, total: elementos.length, tamano }
}
