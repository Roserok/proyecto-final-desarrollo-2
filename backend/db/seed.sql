INSERT INTO tipos_habitacion (nombre, capacidad, tarifa_noche, amenidades)
VALUES ('Sencilla', 1, 120000, ARRAY['Wi-Fi']),
       ('Doble', 2, 180000, ARRAY['Wi-Fi', 'Minibar']),
       ('Familiar', 4, 260000, ARRAY['Wi-Fi', 'Minibar', 'Balcón'])
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO habitaciones (numero, tipo_id)
SELECT (piso * 100 + n)::text, tipo.id
FROM (VALUES (1, 'Sencilla'), (2, 'Doble'), (3, 'Familiar')) AS pisos(piso, nombre)
JOIN tipos_habitacion AS tipo ON tipo.nombre = pisos.nombre
CROSS JOIN generate_series(1, 5) AS numeros(n)
ON CONFLICT (numero) DO NOTHING;
