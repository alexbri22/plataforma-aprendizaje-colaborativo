-- Formación de una actividad (INT-01, incremento 7 de Formación): cursos que
-- quien organiza asigna a todo el grupo o a un participante, como requeridos
-- o sugeridos.

-- CreateTable
CREATE TABLE "cursos_de_actividad" (
    "id_asignacion" TEXT NOT NULL,
    "id_actividad" TEXT NOT NULL,
    "id_curso" TEXT NOT NULL,
    "id_membresia" TEXT,
    "requerido" BOOLEAN NOT NULL DEFAULT true,
    "fecha_asignacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cursos_de_actividad_pkey" PRIMARY KEY ("id_asignacion")
);

-- CreateIndex
CREATE INDEX "cursos_de_actividad_id_actividad_idx" ON "cursos_de_actividad"("id_actividad");

-- CreateIndex
CREATE INDEX "cursos_de_actividad_id_curso_idx" ON "cursos_de_actividad"("id_curso");

-- CreateIndex
CREATE INDEX "cursos_de_actividad_id_membresia_idx" ON "cursos_de_actividad"("id_membresia");

-- AddForeignKey
ALTER TABLE "cursos_de_actividad" ADD CONSTRAINT "cursos_de_actividad_id_actividad_fkey" FOREIGN KEY ("id_actividad") REFERENCES "actividades"("id_actividad") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cursos_de_actividad" ADD CONSTRAINT "cursos_de_actividad_id_curso_fkey" FOREIGN KEY ("id_curso") REFERENCES "cursos"("id_curso") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cursos_de_actividad" ADD CONSTRAINT "cursos_de_actividad_id_membresia_fkey" FOREIGN KEY ("id_membresia") REFERENCES "membresias"("id_membresia") ON DELETE CASCADE ON UPDATE CASCADE;
