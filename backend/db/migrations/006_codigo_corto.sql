ALTER TABLE reservas
  ADD COLUMN codigo_corto varchar(12) UNIQUE
  CHECK (codigo_corto ~ '^[A-HJ-NP-Z2-9]{12}$');
