import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  asignarCursoActividad,
  cambiarRequeridoActividad,
  obtenerFormacionDeActividad,
  quitarAsignacionActividad,
  type DatosAsignacion,
  type FormacionDeActividad,
} from './formacion.api'

/*
 * Formación de una actividad (INT-01, incremento 7). Cada escritura devuelve
 * la formación completa, tal como la ve quien la hizo, y se guarda tal cual:
 * no hay que volver a pedirla.
 */
export function claveFormacionActividad(idActividad: string) {
  return ['formacion-actividad', idActividad] as const
}

export function useFormacionDeActividad(idActividad: string) {
  return useQuery({
    queryKey: claveFormacionActividad(idActividad),
    queryFn: () => obtenerFormacionDeActividad(idActividad),
    retry: false,
  })
}

function useGuardar(idActividad: string) {
  const queryClient = useQueryClient()
  return (formacion: FormacionDeActividad) =>
    queryClient.setQueryData(claveFormacionActividad(idActividad), formacion)
}

export function useAsignarCurso(idActividad: string) {
  const guardar = useGuardar(idActividad)
  return useMutation({
    mutationFn: (datos: DatosAsignacion) => asignarCursoActividad(idActividad, datos),
    onSuccess: guardar,
  })
}

export function useCambiarRequerido(idActividad: string) {
  const guardar = useGuardar(idActividad)
  return useMutation({
    mutationFn: ({ idAsignacion, requerido }: { idAsignacion: string; requerido: boolean }) =>
      cambiarRequeridoActividad(idActividad, idAsignacion, requerido),
    onSuccess: guardar,
  })
}

export function useQuitarAsignacion(idActividad: string) {
  const guardar = useGuardar(idActividad)
  return useMutation({
    mutationFn: (idAsignacion: string) => quitarAsignacionActividad(idActividad, idAsignacion),
    onSuccess: guardar,
  })
}
