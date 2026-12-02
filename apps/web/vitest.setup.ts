import '@testing-library/jest-dom/vitest'
import { IDS_PISTA } from '@plataforma/shared'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(cleanup)

// Las ayudas de primera vez (el "?" que se abre solo y la bienvenida) se
// dan por vistas en todas las pruebas: si no, cualquier pantalla abriría un
// globo o un diálogo encima de lo que la prueba revisa. Las pruebas de
// features/ayuda lo cambian con vi.mocked(obtenerPistasVistas).
vi.mock('./src/features/ayuda/ayuda.api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  obtenerPistasVistas: vi.fn().mockResolvedValue([...IDS_PISTA]),
  marcarPistaVista: vi.fn().mockResolvedValue(undefined),
  reiniciarPistas: vi.fn().mockResolvedValue(undefined),
}))

// jsdom no implementa el desplazamiento. Los popups llevan la vista al primer
// error con scrollIntoView (components/ui/llevarAlPrimerError.ts); aquí no
// hace nada. Una prueba que quiera revisarlo lo reemplaza con vi.fn().
// globalThis: este archivo se revisa con la configuración de Node, sin los
// tipos del DOM.
const prototipo = (globalThis as { Element?: { prototype: { scrollIntoView?: unknown } } }).Element
  ?.prototype
if (prototipo && typeof prototipo.scrollIntoView !== 'function') {
  prototipo.scrollIntoView = () => undefined
}
