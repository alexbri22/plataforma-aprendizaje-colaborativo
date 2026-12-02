-- Corrige 20261130120000_bitacora_al_final_del_proceso: al llevar la
-- bitácora al final del Proceso, esa migración le pasó su 17 a Interacción y
-- le dio 16, para que el reparto siguiera la posición. Los pesos se guardan
-- por aspecto y cada uno debe conservar el suyo: reasignarlos cambia la
-- calificación de quien tiene puntajes distintos en los dos aspectos. Se
-- devuelven en las actividades creadas antes de ese cambio (las nuevas nacen
-- ya con la bitácora al final y su 16).

UPDATE "aspectos_calificacion" a
SET "peso" = CASE WHEN a."clave" = 'bitacora' THEN 17 ELSE 16 END
FROM "componentes_calificacion" c, "actividades" act
WHERE a."id_componente" = c."id_componente"
  AND c."clave" = 'proceso'
  AND act."id_actividad" = c."id_actividad"
  AND act."fecha_creacion" < '2026-11-30'
  AND a."clave" IN ('bitacora', 'interaccion')
  AND (
    SELECT string_agg(x."clave" || ':' || x."peso", ',' ORDER BY x."clave")
    FROM "aspectos_calificacion" x WHERE x."id_componente" = c."id_componente"
  ) = 'bitacora:16,definicion_responsabilidades:17,evaluacion_grupo_habilidades_sociales:16,interaccion:17,interdependencia_positiva:17,responsabilidad_individual_grupal:17';
