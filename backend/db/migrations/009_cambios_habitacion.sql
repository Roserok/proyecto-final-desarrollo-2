ALTER TABLE reservas
  ADD COLUMN ocupacion_desde date,
  ADD CONSTRAINT reservas_ocupacion_desde_valida
    CHECK (ocupacion_desde IS NULL OR (ocupacion_desde >= fecha_entrada AND ocupacion_desde < fecha_salida));

ALTER TABLE reservas DROP CONSTRAINT reservas_sin_solapamientos;
ALTER TABLE reservas ADD CONSTRAINT reservas_sin_solapamientos
  EXCLUDE USING gist (
    habitacion_id WITH =,
    daterange(COALESCE(ocupacion_desde, fecha_entrada), fecha_salida, '[)') WITH &&
  )
  WHERE (estado IN ('Pendiente', 'Confirmada', 'En curso'));

CREATE TABLE cambios_habitacion (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reserva_id integer NOT NULL REFERENCES reservas(id),
  origen_id integer NOT NULL REFERENCES habitaciones(id),
  destino_id integer NOT NULL REFERENCES habitaciones(id),
  fecha_cambio date NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (origen_id <> destino_id)
);
CREATE INDEX cambios_habitacion_reserva_idx ON cambios_habitacion(reserva_id, id);
