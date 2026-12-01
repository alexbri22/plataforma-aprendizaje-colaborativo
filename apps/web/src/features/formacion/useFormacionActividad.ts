import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  asignarCursoActividad,
  cambiarRequeridoActividad,
  marcarFormacionVista,
  obtenerFormacionDeActividad,
  quitarAsignacionActividad,
  type DatosAsignacion,
  type FormacionDeActividad,
} from './formacion.api'
import { useSesion } from '../cuentas'

/*
 * Formación de una actividad (INT-01, incremento 7). Cada escritura devuelve
 * la formación completa, tal como la ve quien la hizo, y se guarda tal cual:
 * no hay que volver a pedirla.
 *
 * La clave lleva el id de la cuenta, como en useProgreso.ts: lo que ve quien
 * organiza (asignaciones a cada persona, quién terminó y cuándo) es privado.
 * Cada mutación anota al empezar de quién era la sesión y guarda la respuesta
 * bajo la clave de esa cuenta. Si la respuesta llega después de que entró otra
 * cuenta, no aparece en la suya.
 */
export function claveFormacionActividad(idUsuario: string, idActividad: string) {
  return ['formacion-actividad', idUsuario, idActividad] as const
}

function useIdUsuario(): string {
  const { usuario } = useSesion()
  return usuario?.idUsuario ?? ''
}

export function useFormacionDeActividad(
  idActividad: string,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const idUsuario = useIdUsuario()
  return useQuery({
    queryKey: claveFormacionActividad(idUsuario, idActividad),
    queryFn: () => obtenerFormacionDeActividad(idActividad),
    enabled: enabled && idUsuario !== '' && idActividad !== '',
    retry: false,
  })
}

/** Cursos que quien participa no ha visto: enciende el punto del menú. */
export function cursosSinVer(formacion: FormacionDeActividad | undefined): number {
  return formacion?.vista === 'participa' ? (formacion.sinVer ?? 0) : 0
}

/** Marca como vistos los cursos de la actividad. Al terminar apaga el punto
 * del menú (sinVer a 0) pero deja las etiquetas "Nuevo" de esta visita: la
 * persona tiene que poder ver cuál es el nuevo. En la siguiente lectura ya no
 * vienen marcados. */
export function useMarcarFormacionVista(idActividad: string) {
  const queryClient = useQueryClient()
  const idUsuario = useIdUsuario()
  return useMutation({
    mutationFn: () => marcarFormacionVista(idActividad),
    onMutate: (): Dueno => ({ idUsuario }),
    onSuccess: (_r, _v, dueno) => {
      if (!dueno?.idUsuario) return
      queryClient.setQueryData<FormacionDeActividad>(
        claveFormacionActividad(dueno.idUsuario, idActividad),
        (previa) => (previa ? { ...previa, sinVer: 0 } : previa),
      )
    },
  })
}

/** Cursos requeridos que quien participa no ha terminado. Para el aviso del
 * menú y de "Datos de la actividad"; quien organiza no tiene "su" estado. */
export function requeridosPendientes(formacion: FormacionDeActividad | undefined): number {
  if (!formacion || formacion.vista !== 'participa') return 0
  return formacion.asignaciones.filter((a) => a.requerido && a.miEstado !== 'terminado').length
}

/** Contexto de una mutación: de quién era la sesión cuando empezó. */
interface Dueno {
  idUsuario: string
}

/** Lo que comparten las tres escrituras: anotar al dueño y guardar la
 * respuesta bajo su clave. */
function useOpcionesDeEscritura(idActividad: string) {
  const queryClient = useQueryClient()
  const idUsuario = useIdUsuario()
  return {
    onMutate: (): Dueno => ({ idUsuario }),
    onSuccess: (formacion: FormacionDeActividad, _variables: unknown, dueno: Dueno | undefined) => {
      if (!dueno?.idUsuario) return
      queryClient.setQueryData(claveFormacionActividad(dueno.idUsuario, idActividad), formacion)
    },
  }
}

export function useAsignarCurso(idActividad: string) {
  const opciones = useOpcionesDeEscritura(idActividad)
  return useMutation({
    mutationFn: (datos: DatosAsignacion) => asignarCursoActividad(idActividad, datos),
    ...opciones,
  })
}

export function useCambiarRequerido(idActividad: string) {
  const opciones = useOpcionesDeEscritura(idActividad)
  return useMutation({
    mutationFn: ({ idAsignacion, requerido }: { idAsignacion: string; requerido: boolean }) =>
      cambiarRequeridoActividad(idActividad, idAsignacion, requerido),
    ...opciones,
  })
}

export function useQuitarAsignacion(idActividad: string) {
  const opciones = useOpcionesDeEscritura(idActividad)
  return useMutation({
    mutationFn: (idAsignacion: string) => quitarAsignacionActividad(idActividad, idAsignacion),
    ...opciones,
  })
}
