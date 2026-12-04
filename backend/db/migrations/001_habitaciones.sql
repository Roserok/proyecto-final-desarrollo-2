CREATE TABLE tipos_habitacion (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre text NOT NULL UNIQUE CHECK (btrim(nombre) <> ''),
  capacidad integer NOT NULL CHECK (capacidad > 0),
  tarifa_noche numeric(12,2) NOT NULL CHECK (tarifa_noche >= 0),
  amenidades text[] NOT NULL DEFAULT '{}',
  imagenes text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE habitaciones (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  numero text NOT NULL UNIQUE CHECK (btrim(numero) <> ''),
  tipo_id integer NOT NULL REFERENCES tipos_habitacion(id),
  estado text NOT NULL DEFAULT 'Disponible'
    CHECK (estado IN ('Disponible', 'Ocupada', 'En limpieza', 'En mantenimiento'))
);
