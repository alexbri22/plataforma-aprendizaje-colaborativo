-- La bitácora sale del Proyecto colaborativo y pasa al Proceso colaborativo
-- (propuesta de pantallas del 21 nov): es la reflexión de cada quien sobre el
-- proceso y su aprendizaje. Se mueve el aspecto con su instrumento, así que
-- los puntajes capturados se conservan. En el Proceso va después de
-- Responsabilidad individual y grupal (orden 3).
--
-- Pesos:
--  - Si los dos componentes tienen el reparto con el que nacen (Proyecto
--    17/17/17/17/16 con la bitácora en 16, Proceso 20 en cada aspecto), se
--    pasa al reparto nuevo: Proyecto 20 por elemento y Proceso
--    17/17/17/17/16/16.
--  - Si no, la bitácora se mueve con el peso que tenía. Con peso 0 (las
--    actividades anteriores a la calificación ponderada) nada cambia; con un
--    reparto ajustado a mano, Planeación avisa que las sumas ya no dan 100.

CREATE TEMP TABLE "reparto_por_defecto" AS
SELECT pr."id_actividad"
FROM "componentes_calificacion" pr
JOIN "componentes_calificacion" pc
  ON pc."id_actividad" = pr."id_actividad" AND pc."clave" = 'proceso'
WHERE pr."clave" = 'proyecto'
  AND (
    SELECT string_agg(a."clave" || ':' || a."peso", ',' ORDER BY a."clave")
    FROM "aspectos_calificacion" a WHERE a."id_componente" = pr."id_componente"
  ) = 'avances:17,bitacora:16,metas:17,planeacion:17,producto:16,recursos:17'
  AND NOT EXISTS (
    SELECT 1 FROM "aspectos_calificacion" a
    WHERE a."id_componente" = pc."id_componente" AND a."peso" <> 20
  )
  AND (SELECT COUNT(*) FROM "aspectos_calificacion" a WHERE a."id_componente" = pc."id_componente") = 5;

-- Lugar para la bitácora en el Proceso.
UPDATE "aspectos_calificacion" a
SET "orden" = a."orden" + 1
FROM "componentes_calificacion" c
WHERE a."id_componente" = c."id_componente"
  AND c."clave" = 'proceso'
  AND a."orden" >= 3;

UPDATE "aspectos_calificacion" a
SET "id_componente" = pc."id_componente",
    "orden" = 3
FROM "componentes_calificacion" pr, "componentes_calificacion" pc
WHERE a."id_componente" = pr."id_componente"
  AND a."clave" = 'bitacora'
  AND pr."clave" = 'proyecto'
  AND pc."id_actividad" = pr."id_actividad"
  AND pc."clave" = 'proceso';

-- Reparto nuevo donde seguía el de origen.
UPDATE "aspectos_calificacion" a
SET "peso" = 20
FROM "componentes_calificacion" c
WHERE a."id_componente" = c."id_componente"
  AND c."clave" = 'proyecto'
  AND c."id_actividad" IN (SELECT "id_actividad" FROM "reparto_por_defecto");

UPDATE "aspectos_calificacion" a
SET "peso" = CASE WHEN a."orden" <= 3 THEN 17 ELSE 16 END
FROM "componentes_calificacion" c
WHERE a."id_componente" = c."id_componente"
  AND c."clave" = 'proceso'
  AND c."id_actividad" IN (SELECT "id_actividad" FROM "reparto_por_defecto");

DROP TABLE "reparto_por_defecto";
