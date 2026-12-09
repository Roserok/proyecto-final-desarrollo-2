CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE reservas
  ADD CONSTRAINT reservas_sin_solapamientos
  EXCLUDE USING gist (
    habitacion_id WITH =,
    daterange(fecha_entrada, fecha_salida, '[)') WITH &&
  )
  WHERE (estado IN ('Pendiente', 'Confirmada', 'En curso'));
