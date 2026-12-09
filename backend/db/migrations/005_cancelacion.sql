ALTER TABLE reservas
  ADD COLUMN cancelada_en timestamptz,
  ADD COLUMN cargo_cancelacion numeric(14,2) CHECK (cargo_cancelacion >= 0);
