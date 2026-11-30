-- Incremento 7 de Formación: lección de autoevaluación. El cuestionario vive
-- en la lección (JSON, con la opción correcta y la retroalimentación) y el
-- resultado de cada persona en su propia tabla, privada como la reflexión.

-- AlterEnum
ALTER TYPE "tipo_leccion" ADD VALUE 'autoevaluacion';

-- AlterTable
ALTER TABLE "lecciones_curso" ADD COLUMN     "cuestionario" JSONB;

-- CreateTable
CREATE TABLE "resultados_autoevaluacion" (
    "id_inscripcion" TEXT NOT NULL,
    "id_leccion" TEXT NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "mejor_porcentaje" INTEGER NOT NULL DEFAULT 0,
    "aprobada" BOOLEAN NOT NULL DEFAULT false,
    "fecha_aprobacion" TIMESTAMP(3),
    "fecha_ultimo" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resultados_autoevaluacion_pkey" PRIMARY KEY ("id_inscripcion","id_leccion")
);

-- CreateIndex
CREATE INDEX "resultados_autoevaluacion_id_leccion_idx" ON "resultados_autoevaluacion"("id_leccion");

-- AddForeignKey
ALTER TABLE "resultados_autoevaluacion" ADD CONSTRAINT "resultados_autoevaluacion_id_inscripcion_fkey" FOREIGN KEY ("id_inscripcion") REFERENCES "inscripciones_curso"("id_inscripcion") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resultados_autoevaluacion" ADD CONSTRAINT "resultados_autoevaluacion_id_leccion_fkey" FOREIGN KEY ("id_leccion") REFERENCES "lecciones_curso"("id_leccion") ON DELETE CASCADE ON UPDATE CASCADE;
