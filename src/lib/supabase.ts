import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Rack = {
  id: string;
  name: string;
  description: string | null;
  aisle_count: number;
  level_count: number;
  cell_count: number;
  pos_x: number;
  pos_y: number;
  rotation: number;
  width: number;
  depth: number;
  grid_col: string;
  grid_row: number;
  grid_col_span: number;
  grid_row_span: number;
  created_at: string;
};

export type RackWithPosition = Rack & {
  total_cells: number;
  occupied_cells: number;
};

export type WarehousePath = {
  id: string;
  name: string;
  color: string;
  points: { x: number; y: number }[];
  grid_points: { col: string; row: number }[];
  created_at: string;
};

export type RackCell = {
  id: string;
  rack_id: string;
  aisle_number: number;
  level_number: number;
  cell_number: number;
  label: string | null;
  occupied: boolean;
};

export type Trolley = {
  id: string;
  name: string;
  description: string | null;
  level_count: number;
  bin_count: number;
  created_at: string;
};

export type TrolleyBin = {
  id: string;
  trolley_id: string;
  level_number: number;
  bin_number: number;
  label: string | null;
  occupied: boolean;
};
