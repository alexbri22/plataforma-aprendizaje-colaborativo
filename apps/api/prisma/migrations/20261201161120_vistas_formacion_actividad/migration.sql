-- CreateTable
CREATE TABLE "vistas_formacion_actividad" (
    "id_membresia" TEXT NOT NULL,
    "vista_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vistas_formacion_actividad_pkey" PRIMARY KEY ("id_membresia")
);

-- AddForeignKey
ALTER TABLE "vistas_formacion_actividad" ADD CONSTRAINT "vistas_formacion_actividad_id_membresia_fkey" FOREIGN KEY ("id_membresia") REFERENCES "membresias"("id_membresia") ON DELETE CASCADE ON UPDATE CASCADE;
