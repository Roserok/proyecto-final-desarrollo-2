CREATE TABLE reservas (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  habitacion_id integer NOT NULL REFERENCES habitaciones(id),
  fecha_entrada date NOT NULL,
  fecha_salida date NOT NULL,
  estado text NOT NULL DEFAULT 'Pendiente'
    CHECK (estado IN ('Pendiente', 'Confirmada', 'En curso', 'Finalizada', 'Cancelada')),
  CHECK (fecha_entrada < fecha_salida)
);

CREATE INDEX reservas_habitacion_fechas_idx
  ON reservas (habitacion_id, fecha_entrada, fecha_salida);
