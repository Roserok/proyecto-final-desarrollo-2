INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche, amenidades, imagenes)
VALUES ('Sencilla', 1, 120000, ARRAY['Wi-Fi'], ARRAY['/habitaciones/1.jpg']),
       ('Doble', 2, 180000, ARRAY['Wi-Fi', 'Minibar'], ARRAY['/habitaciones/2.jpg']),
       ('Familiar', 4, 260000, ARRAY['Wi-Fi', 'Minibar', 'Balcón'], ARRAY['/habitaciones/3.jpg'])
ON CONFLICT (nombre) DO UPDATE SET imagenes = EXCLUDED.imagenes
WHERE cardinality(tipos_habitacion.imagenes) = 0;

INSERT INTO habitaciones (numero, tipo_id)
SELECT (piso * 100 + n)::text, tipo.id
FROM (VALUES (1, 'Sencilla'), (2, 'Doble'), (3, 'Familiar')) AS pisos(piso, nombre)
JOIN tipos_habitacion AS tipo ON tipo.nombre = pisos.nombre
CROSS JOIN generate_series(1, 5) AS numeros(n)
ON CONFLICT (numero) DO NOTHING;
