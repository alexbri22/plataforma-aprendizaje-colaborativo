-- Sin acciones manuales de cierre (11 dic 2026): iniciar el cierre y
-- archivar ocurren solo por fecha, y para adelantarlas se mueve la fecha de
-- término o los días para reconocer en Planeación. El permiso de
-- co-organizador que las cubría ya no concede nada.
-- El borrado va en la misma transacción que el cambio de enum: si la
-- conversión falla, las concesiones no se pierden.
BEGIN;
DELETE FROM "permisos_coorganizador" WHERE "permiso" = 'iniciar_cierre_y_archivar';

-- AlterEnum
CREATE TYPE "permiso_coorganizador_new" AS ENUM ('configurar_actividad', 'gestionar_inscripcion', 'gestionar_equipos', 'calificar_y_comentar', 'leer_bitacoras', 'otorgar_insignias', 'desactivar_participantes', 'consultar_historial_completo', 'gestionar_coorganizadores');
ALTER TABLE "permisos_coorganizador" ALTER COLUMN "permiso" TYPE "permiso_coorganizador_new" USING ("permiso"::text::"permiso_coorganizador_new");
ALTER TYPE "permiso_coorganizador" RENAME TO "permiso_coorganizador_old";
ALTER TYPE "permiso_coorganizador_new" RENAME TO "permiso_coorganizador";
DROP TYPE "public"."permiso_coorganizador_old";
COMMIT;
