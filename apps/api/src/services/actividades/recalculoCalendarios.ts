import type { Prisma } from '@prisma/client'
import {
  CLAVES_COMPONENTE,
  NOMBRE_ELEMENTO_CON_CALENDARIO,
  NOMBRE_TIPO,
  recalcularCalendario,
  type TipoInstrumento,
} from '@plataforma/shared'
import { aFechaCalendario, parsearFechaCalendario } from '../../utilidades/fechas.js'

// Al mover el inicio o el término de la actividad (editarActividad), los
// calendarios que dependen de esas fechas se vuelven a generar con su misma
// periodicidad: los periodos de revisión de cada elemento y de la bitácora,
// y las aplicaciones de los instrumentos del proceso colaborativo. Solo los
// que siguen tal como se generaron y sin mover nada que ya empezó o tiene
// entregas (recalcularCalendario, de shared); el resto se queda igual y se
// devuelve su nombre para avisar a quien organiza que lo revise.
//
// Se aplica por orden y no borrando y creando: lo que ya existe conserva su
// identificador, del que cuelgan respuestas, entregas y puntajes.

interface Fechas {
  fechaInicio: string
  fechaTermino: string
}

const fecha = (texto: string) => parsearFechaCalendario(texto) as Date

export async function recalcularCalendariosDeActividad(
  tx: Prisma.TransactionClient,
  idActividad: string,
  anteriores: Fechas,
  nuevas: Fechas,
  hoy: string,
): Promise<string[]> {
  const sinRecalcular: string[] = []

  // Periodos de revisión, agrupados por elemento.
  const periodos = await tx.periodoReporte.findMany({
    where: { idActividad },
    orderBy: { orden: 'asc' },
  })
  const porElemento = new Map<string, typeof periodos>()
  for (const periodo of periodos) {
    porElemento.set(periodo.elemento, [...(porElemento.get(periodo.elemento) ?? []), periodo])
  }

  for (const [elemento, actuales] of porElemento) {
    // Un periodo cancelado es un ajuste a mano: el calendario ya no es el
    // generado.
    const nuevos = actuales.some((p) => p.estado !== 'activo')
      ? null
      : recalcularCalendario(
          actuales.map((p) => ({
            orden: p.orden,
            inicio: aFechaCalendario(p.fechaInicio),
            fin: aFechaCalendario(p.fechaFin),
            fijo: aFechaCalendario(p.fechaInicio) <= hoy,
          })),
          anteriores,
          nuevas,
        )
    if (!nuevos) {
      sinRecalcular.push(NOMBRE_ELEMENTO_CON_CALENDARIO[elemento] ?? elemento)
      continue
    }

    for (const [i, nuevo] of nuevos.entries()) {
      const datos = { fechaInicio: fecha(nuevo.inicio), fechaFin: fecha(nuevo.fin) }
      const existente = actuales[i]
      if (existente) {
        await tx.periodoReporte.update({ where: { idPeriodo: existente.idPeriodo }, data: datos })
      } else {
        await tx.periodoReporte.create({
          data: { idActividad, elemento, orden: nuevo.orden, ...datos },
        })
      }
    }
    const sobrantes = actuales.slice(nuevos.length).map((p) => p.idPeriodo)
    if (sobrantes.length > 0) {
      await tx.periodoReporte.deleteMany({ where: { idPeriodo: { in: sobrantes } } })
    }
  }

  // Aplicaciones de los instrumentos del proceso: solo las que tienen fecha
  // (una aplicación única sin fecha no depende del calendario).
  const aspectos = await tx.aspectoCalificacion.findMany({
    where: { componente: { idActividad, clave: CLAVES_COMPONENTE.proceso } },
    include: {
      instrumentos: {
        orderBy: { orden: 'asc' },
        include: { _count: { select: { respuestas: true, entregas: true, puntajes: true } } },
      },
    },
  })

  for (const aspecto of aspectos) {
    const actuales = aspecto.instrumentos
    if (actuales.length === 0 || actuales.some((i) => i.fechaPlanificada === null)) continue
    const conDatos = (i: (typeof actuales)[number]) =>
      i._count.respuestas + i._count.entregas + i._count.puntajes > 0

    const nuevos = recalcularCalendario(
      actuales.map((i) => ({
        orden: i.orden,
        inicio: aFechaCalendario(i.fechaPlanificada as Date),
        fijo: conDatos(i) || aFechaCalendario(i.fechaPlanificada as Date) <= hoy,
      })),
      anteriores,
      nuevas,
    )
    // Al acortar, las aplicaciones que sobran se borran: si quien organiza ya
    // les escribió el enlace, se perdería sin aviso.
    const conEnlace = actuales.slice(nuevos?.length ?? 0).some((i) => i.enlace)
    if (!nuevos || conEnlace) {
      sinRecalcular.push(aspecto.nombre)
      continue
    }

    // Las aplicaciones nuevas copian el formato de la última existente; las
    // existentes conservan el suyo (y su enlace) y solo cambian de fecha.
    const modelo = actuales[actuales.length - 1]
    for (const [i, nuevo] of nuevos.entries()) {
      const existente = actuales[i]
      if (existente) {
        await tx.instrumento.update({
          where: { idInstrumento: existente.idInstrumento },
          data: { fechaPlanificada: fecha(nuevo.inicio) },
        })
      } else {
        await tx.instrumento.create({
          data: {
            idAspecto: aspecto.idAspecto,
            tipo: modelo.tipo,
            origen: modelo.origen,
            clavePlantilla: modelo.clavePlantilla,
            enlace: null,
            nombre: `${modelo.tipo ? NOMBRE_TIPO[modelo.tipo as TipoInstrumento] : modelo.nombre} ${i + 1}`,
            fechaPlanificada: fecha(nuevo.inicio),
            orden: nuevo.orden,
          },
        })
      }
    }
    const sobrantes = actuales.slice(nuevos.length).map((i) => i.idInstrumento)
    if (sobrantes.length > 0) {
      await tx.instrumento.deleteMany({ where: { idInstrumento: { in: sobrantes } } })
    }
  }

  return sinRecalcular
}
