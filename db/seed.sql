-- Published prices in cents/litre, checked 2026-12-24 against third-party reports of DMPR figures.
-- Diesel and paraffin are wholesale prices. November: petrol only.
INSERT INTO fuel_prices (fuel_type, region, price_cents, effective_date) VALUES
 ('ulp93','inland',2987,'2026-11-04'),('ulp95','inland',3024,'2026-11-04'),
 ('ulp93','coastal',2900,'2026-11-04'),('ulp95','coastal',2937,'2026-11-04'),
 ('ulp93','inland',2635,'2026-12-02'),('ulp95','inland',2672,'2026-12-02'),
 ('ulp93','coastal',2548,'2026-12-02'),('ulp95','coastal',2585,'2026-12-02'),
 ('diesel500','inland',3037,'2026-12-02'),('diesel500','coastal',2950,'2026-12-02'),
 ('diesel50','inland',3066,'2026-12-02'),('diesel50','coastal',2979,'2026-12-02'),
 ('paraffin','inland',2396,'2026-12-02'),('paraffin','coastal',2290,'2026-12-02')
ON CONFLICT DO NOTHING;
