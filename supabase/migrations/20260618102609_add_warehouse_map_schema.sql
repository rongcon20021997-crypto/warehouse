-- Add position and rotation to racks for warehouse map
ALTER TABLE racks
  ADD COLUMN IF NOT EXISTS pos_x float NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pos_y float NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rotation float NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS width float NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS depth float NOT NULL DEFAULT 1;

-- Warehouse paths table
CREATE TABLE IF NOT EXISTS warehouse_paths (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  color text NOT NULL DEFAULT '#3B82F6',
  points jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE warehouse_paths ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_paths" ON warehouse_paths;
CREATE POLICY "anon_select_paths" ON warehouse_paths FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_paths" ON warehouse_paths;
CREATE POLICY "anon_insert_paths" ON warehouse_paths FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_paths" ON warehouse_paths;
CREATE POLICY "anon_update_paths" ON warehouse_paths FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_paths" ON warehouse_paths;
CREATE POLICY "anon_delete_paths" ON warehouse_paths FOR DELETE TO anon, authenticated USING (true);
