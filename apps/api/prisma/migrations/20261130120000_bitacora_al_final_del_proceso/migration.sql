-- La bitácora va al final del Proceso colaborativo, no después de
-- Responsabilidad individual y grupal (revisión del 30 nov). Solo cambia el
-- orden; donde el reparto seguía siendo el de origen (17/17/17/17/16/16 con la
-- bitácora en 17), se reasigna para que siga el orden nuevo: Interacción pasa
-- a 17 y la bitácora a 16. Un reparto ajustado a mano no se toca.

UPDATE "aspectos_calificacion" a
SET "peso" = CASE WHEN a."clave" = 'bitacora' THEN 16 ELSE 17 END
FROM "componentes_calificacion" c
WHERE a."id_componente" = c."id_componente"
  AND c."clave" = 'proceso'
  AND a."clave" IN ('bitacora', 'interaccion')
  AND (
    SELECT string_agg(x."clave" || ':' || x."peso", ',' ORDER BY x."clave")
    FROM "aspectos_calificacion" x WHERE x."id_componente" = c."id_componente"
  ) = 'bitacora:17,definicion_responsabilidades:17,evaluacion_grupo_habilidades_sociales:16,interaccion:16,interdependencia_positiva:17,responsabilidad_individual_grupal:17';

-- Los aspectos que iban después de la bitácora suben un lugar.
UPDATE "aspectos_calificacion" a
SET "orden" = a."orden" - 1
FROM "aspectos_calificacion" b
WHERE b."id_componente" = a."id_componente"
  AND b."clave" = 'bitacora'
  AND a."orden" > b."orden";

-- Y la bitácora va al último.
UPDATE "aspectos_calificacion" b
SET "orden" = (
  SELECT COUNT(*) - 1 FROM "aspectos_calificacion" x WHERE x."id_componente" = b."id_componente"
)
WHERE b."clave" = 'bitacora';
