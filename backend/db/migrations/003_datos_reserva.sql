ALTER TABLE reservas
  ADD COLUMN codigo uuid UNIQUE,
  ADD COLUMN nombre_huesped text,
  ADD COLUMN huespedes integer CHECK (huespedes > 0),
  ADD COLUMN tarifa_noche numeric(12,2) CHECK (tarifa_noche >= 0),
  ADD COLUMN subtotal numeric(14,2) CHECK (subtotal >= 0),
  ADD COLUMN recargo numeric(14,2) CHECK (recargo >= 0),
  ADD COLUMN total numeric(14,2) CHECK (total >= 0);
