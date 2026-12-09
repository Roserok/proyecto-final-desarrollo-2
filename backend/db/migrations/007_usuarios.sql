CREATE TABLE usuarios (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email varchar(254) NOT NULL UNIQUE,
  clave_hash text NOT NULL,
  rol varchar(20) NOT NULL CHECK (rol IN ('huesped', 'recepcionista', 'administrador')),
  activo boolean NOT NULL DEFAULT true
);

ALTER TABLE reservas ADD COLUMN usuario_id integer REFERENCES usuarios(id);
