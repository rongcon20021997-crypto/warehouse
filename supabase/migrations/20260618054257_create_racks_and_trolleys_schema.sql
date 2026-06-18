/*
# Create racks and trolleys schema for warehouse management

1. New Tables
- `racks`: stores rack configurations (clothing storage racks)
  - `id` (uuid, primary key)
  - `name` (text, not null) - rack name/identifier
  - `description` (text)
  - `aisle_count` (int, not null) - number of aisles/rows
  - `level_count` (int, not null) - number of levels/tiers per aisle
  - `cell_count` (int, not null) - number of cells per level
  - `created_at` (timestamp)

- `rack_cells`: individual cells within each rack
  - `id` (uuid, primary key)
  - `rack_id` (uuid, foreign key to racks)
  - `aisle_number` (int, not null) - aisle index (1-based)
  - `level_number` (int, not null) - level index (1-based)
  - `cell_number` (int, not null) - cell index (1-based)
  - `label` (text) - display label for the cell
  - `occupied` (boolean, default false)
  - `created_at` (timestamp)

- `trolleys`: stores trolley configurations (rolling carts)
  - `id` (uuid, primary key)
  - `name` (text, not null) - trolley name/identifier
  - `description` (text)
  - `level_count` (int, not null) - number of levels/tiers
  - `bin_count` (int, not null) - number of bins per level
  - `created_at` (timestamp)

- `trolley_bins`: individual bins within each trolley
  - `id` (uuid, primary key)
  - `trolley_id` (uuid, foreign key to trolleys)
  - `level_number` (int, not null) - level index (1-based)
  - `bin_number` (int, not null) - bin index (1-based)
  - `label` (text) - display label for the bin
  - `occupied` (boolean, default false)
  - `created_at` (timestamp)

2. Security
- Enable RLS on all 4 tables.
- Allow anon and authenticated users full CRUD access (single-tenant app, no auth required).
*/

CREATE TABLE IF NOT EXISTS racks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  aisle_count int NOT NULL DEFAULT 1,
  level_count int NOT NULL DEFAULT 1,
  cell_count int NOT NULL DEFAULT 1,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rack_cells (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rack_id uuid NOT NULL REFERENCES racks(id) ON DELETE CASCADE,
  aisle_number int NOT NULL,
  level_number int NOT NULL,
  cell_number int NOT NULL,
  label text,
  occupied boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trolleys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  level_count int NOT NULL DEFAULT 1,
  bin_count int NOT NULL DEFAULT 1,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trolley_bins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trolley_id uuid NOT NULL REFERENCES trolleys(id) ON DELETE CASCADE,
  level_number int NOT NULL,
  bin_number int NOT NULL,
  label text,
  occupied boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE racks ENABLE ROW LEVEL SECURITY;
ALTER TABLE rack_cells ENABLE ROW LEVEL SECURITY;
ALTER TABLE trolleys ENABLE ROW LEVEL SECURITY;
ALTER TABLE trolley_bins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_racks" ON racks;
CREATE POLICY "anon_select_racks" ON racks FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_racks" ON racks;
CREATE POLICY "anon_insert_racks" ON racks FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_racks" ON racks;
CREATE POLICY "anon_update_racks" ON racks FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_racks" ON racks;
CREATE POLICY "anon_delete_racks" ON racks FOR DELETE
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_select_rack_cells" ON rack_cells;
CREATE POLICY "anon_select_rack_cells" ON rack_cells FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_rack_cells" ON rack_cells;
CREATE POLICY "anon_insert_rack_cells" ON rack_cells FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_rack_cells" ON rack_cells;
CREATE POLICY "anon_update_rack_cells" ON rack_cells FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_rack_cells" ON rack_cells;
CREATE POLICY "anon_delete_rack_cells" ON rack_cells FOR DELETE
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_select_trolleys" ON trolleys;
CREATE POLICY "anon_select_trolleys" ON trolleys FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_trolleys" ON trolleys;
CREATE POLICY "anon_insert_trolleys" ON trolleys FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_trolleys" ON trolleys;
CREATE POLICY "anon_update_trolleys" ON trolleys FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_trolleys" ON trolleys;
CREATE POLICY "anon_delete_trolleys" ON trolleys FOR DELETE
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_select_trolley_bins" ON trolley_bins;
CREATE POLICY "anon_select_trolley_bins" ON trolley_bins FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_trolley_bins" ON trolley_bins;
CREATE POLICY "anon_insert_trolley_bins" ON trolley_bins FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_trolley_bins" ON trolley_bins;
CREATE POLICY "anon_update_trolley_bins" ON trolley_bins FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_trolley_bins" ON trolley_bins;
CREATE POLICY "anon_delete_trolley_bins" ON trolley_bins FOR DELETE
  TO anon, authenticated USING (true);
