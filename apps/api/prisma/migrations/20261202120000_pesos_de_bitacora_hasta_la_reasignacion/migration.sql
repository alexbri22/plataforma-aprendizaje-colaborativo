-- Completa 20261130140000_pesos_de_bitacora_sin_reasignar. Esa migración
-- devolvió los pesos a las actividades creadas antes del 30 nov, pero la
-- reasignación de 20261130120000_bitacora_al_final_del_proceso tocó todas las
-- que existían cuando corrió, también las creadas ese mismo día antes. El
-- corte exacto no es una fecha fija sino el momento en que esa migración
-- terminó en esta base: lo creado después ya nació con la bitácora al final y
-- su 16, y no se toca. Lo anterior al 30 nov ya lo corrigió la otra migración
-- (y su reparto ya no coincide con el de abajo, así que no se invierte dos
-- veces).

UPDATE "aspectos_calificacion" a
SET "peso" = CASE WHEN a."clave" = 'bitacora' THEN 17 ELSE 16 END
FROM "componentes_calificacion" c, "actividades" act
WHERE a."id_componente" = c."id_componente"
  AND c."clave" = 'proceso'
  AND act."id_actividad" = c."id_actividad"
  AND act."fecha_creacion" >= '2026-11-30'
  AND act."fecha_creacion" < (
    SELECT MAX(m."finished_at") AT TIME ZONE 'UTC'
    FROM "_prisma_migrations" m
    WHERE m."migration_name" = '20261130120000_bitacora_al_final_del_proceso'
      AND m."rolled_back_at" IS NULL
  )
  AND a."clave" IN ('bitacora', 'interaccion')
  AND (
    SELECT string_agg(x."clave" || ':' || x."peso", ',' ORDER BY x."clave")
    FROM "aspectos_calificacion" x WHERE x."id_componente" = c."id_componente"
  ) = 'bitacora:16,definicion_responsabilidades:17,evaluacion_grupo_habilidades_sociales:16,interaccion:17,interdependencia_positiva:17,responsabilidad_individual_grupal:17';
