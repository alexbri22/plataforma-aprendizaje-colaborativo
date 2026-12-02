import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import {
  cerrarSesion,
  iniciarSesion,
  obtenerSesionActual,
  registrarUsuario,
  type CredencialesIngreso,
  type DatosRegistro,
  type Usuario,
} from './api'

// Clave única para la sesión actual: docs/diseno-desarrollo-general.md §2.1
// fija que la caché de TanStack Query es la única copia del estado del
// servidor en el cliente — ningún componente guarda una segunda copia.
export const CLAVE_SESION = ['sesion'] as const

export function useSesion() {
  const { data, isPending } = useQuery({
    queryKey: CLAVE_SESION,
    queryFn: obtenerSesionActual,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  return { usuario: data ?? null, cargando: isPending }
}

// Un cambio de identidad (entrar, registrarse o salir) puede suceder con
// queries privadas de la cuenta anterior aún en caché — por ejemplo entrando
// directamente a /ingresar sin haber recargado la página. Sin esto, esas
// queries se sirven desde caché antes de revalidar y se filtran datos de la
// cuenta anterior a la nueva.
function limpiarCachePrivada(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== CLAVE_SESION[0],
  })
  oyentesDeIdentidad.forEach((oyente) => oyente())
}

// Lo que otros módulos guardan por sesión fuera de la caché (la guía de
// inicio cerrada, en ayuda) tampoco debe pasar de una sesión a otra. Se
// suscriben aquí en lugar de que Cuentas los conozca.
const oyentesDeIdentidad = new Set<() => void>()

export function alCambiarDeIdentidad(oyente: () => void) {
  oyentesDeIdentidad.add(oyente)
  return () => oyentesDeIdentidad.delete(oyente)
}

export function useIniciarSesionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (credenciales: CredencialesIngreso) => iniciarSesion(credenciales),
    onSuccess: (usuario: Usuario) => {
      limpiarCachePrivada(queryClient)
      queryClient.setQueryData(CLAVE_SESION, usuario)
    },
  })
}

export function useRegistrarUsuarioMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (datos: DatosRegistro) => registrarUsuario(datos),
    onSuccess: (usuario: Usuario) => {
      limpiarCachePrivada(queryClient)
      queryClient.setQueryData(CLAVE_SESION, usuario)
    },
  })
}

export function useCerrarSesionMutation() {
  const olvidarSesion = useOlvidarSesion()
  return useMutation({
    mutationFn: cerrarSesion,
    onSuccess: olvidarSesion,
  })
}

/** Cierra la sesión solo en el servidor; la de este navegador se queda hasta
 * llamar a useOlvidarSesion. Para quien necesita elegir cuándo se borra: la
 * barra de la app (AppShell) primero sale de la pantalla protegida y luego la
 * olvida, para que la guarda de esa ruta no mande a /ingresar. */
export function useCerrarSesionEnServidor() {
  return useMutation({ mutationFn: cerrarSesion })
}

/** Borra de este navegador la sesión y todo lo privado de la cuenta, sin
 * llamar al servidor. */
export function useOlvidarSesion() {
  const queryClient = useQueryClient()
  return useCallback(() => {
    limpiarCachePrivada(queryClient)
    queryClient.setQueryData(CLAVE_SESION, null)
  }, [queryClient])
}
