-- Replace float positions with grid-based positions (col letter + row number)
ALTER TABLE racks
  ADD COLUMN IF NOT EXISTS grid_col text NOT NULL DEFAULT 'A',
  ADD COLUMN IF NOT EXISTS grid_row int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS grid_col_span int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS grid_row_span int NOT NULL DEFAULT 2;

-- Migrate existing float positions to grid (reset to default, users will re-place)
UPDATE racks SET grid_col = 'A', grid_row = 1 WHERE grid_col = 'A' AND grid_row = 1;

-- Also update warehouse_paths to store grid cell sequences
ALTER TABLE warehouse_paths
  ADD COLUMN IF NOT EXISTS grid_points jsonb NOT NULL DEFAULT '[]';
