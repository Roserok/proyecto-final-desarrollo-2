CREATE TABLE dotacion (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  habitacion_id integer NOT NULL REFERENCES habitaciones(id),
  nombre varchar(120) NOT NULL CHECK (btrim(nombre) <> ''),
  categoria varchar(20) NOT NULL CHECK (categoria IN ('toalla', 'kit', 'minibar')),
  existencia integer NOT NULL CHECK (existencia >= 0),
  minimo integer NOT NULL CHECK (minimo >= 0),
  precio numeric(12,2) NOT NULL DEFAULT 0 CHECK (precio >= 0),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  UNIQUE (habitacion_id, nombre)
);

CREATE TABLE consumos_minibar (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  solicitud_id uuid NOT NULL UNIQUE,
  reserva_id integer NOT NULL REFERENCES reservas(id),
  dotacion_id integer NOT NULL REFERENCES dotacion(id),
  nombre varchar(120) NOT NULL,
  cantidad integer NOT NULL CHECK (cantidad > 0),
  precio_unitario numeric(12,2) NOT NULL CHECK (precio_unitario >= 0),
  creado_en timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX consumos_minibar_reserva_idx ON consumos_minibar(reserva_id);
