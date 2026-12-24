CREATE TABLE IF NOT EXISTS fuel_prices (
  id             SERIAL PRIMARY KEY,
  fuel_type      TEXT NOT NULL CHECK (fuel_type IN ('ulp93','ulp95','diesel50','diesel500','paraffin')),
  region         TEXT NOT NULL CHECK (region IN ('inland','coastal')),
  price_cents    NUMERIC(8,2) NOT NULL CHECK (price_cents > 0),
  effective_date DATE NOT NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (fuel_type, region, effective_date)
);
