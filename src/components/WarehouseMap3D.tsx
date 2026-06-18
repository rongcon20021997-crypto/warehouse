import { useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Text } from '@react-three/drei';
import * as THREE from 'three';
import type { RackWithPosition, WarehousePath } from '../lib/supabase';

// Grid config: columns A-L, rows 1-10
export const GRID_COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];
export const GRID_ROWS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const CELL_SIZE = 3; // world units per grid cell

function colIndex(col: string) {
  return GRID_COLS.indexOf(col);
}

function cellCenter(col: string, row: number) {
  const ci = colIndex(col);
  const ri = row - 1;
  // Origin at grid center
  const offsetX = -(GRID_COLS.length * CELL_SIZE) / 2 + CELL_SIZE / 2;
  const offsetZ = -(GRID_ROWS.length * CELL_SIZE) / 2 + CELL_SIZE / 2;
  return {
    x: offsetX + ci * CELL_SIZE,
    z: offsetZ + ri * CELL_SIZE,
  };
}

function GridFloor() {
  const totalW = GRID_COLS.length * CELL_SIZE;
  const totalD = GRID_ROWS.length * CELL_SIZE;

  return (
    <group>
      {/* Base floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[totalW + 4, totalD + 4]} />
        <meshStandardMaterial color="#F1F5F9" roughness={0.9} />
      </mesh>

      {/* Grid cell tiles */}
      {GRID_COLS.map((col, ci) =>
        GRID_ROWS.map((row, ri) => {
          const { x, z } = cellCenter(col, row);
          const isEven = (ci + ri) % 2 === 0;
          return (
            <mesh key={`tile-${col}${row}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, -0.01, z]}>
              <planeGeometry args={[CELL_SIZE - 0.06, CELL_SIZE - 0.06]} />
              <meshStandardMaterial color={isEven ? '#E2E8F0' : '#EEF2F7'} roughness={0.95} />
            </mesh>
          );
        })
      )}

      {/* Column labels (A, B, C...) */}
      {GRID_COLS.map((col, ci) => {
        const offsetX = -(GRID_COLS.length * CELL_SIZE) / 2 + CELL_SIZE / 2;
        const offsetZ = -(GRID_ROWS.length * CELL_SIZE) / 2;
        const x = offsetX + ci * CELL_SIZE;
        return (
          <Text
            key={`col-label-${col}`}
            position={[x, 0.05, offsetZ - 1.0]}
            fontSize={0.55}
            color="#64748B"
            anchorX="center"
            anchorY="middle"
            rotation={[-Math.PI / 2, 0, 0]}
            fontWeight="bold"
          >
            {col}
          </Text>
        );
      })}

      {/* Row labels (1, 2, 3...) */}
      {GRID_ROWS.map((row, ri) => {
        const offsetX = -(GRID_COLS.length * CELL_SIZE) / 2;
        const offsetZ = -(GRID_ROWS.length * CELL_SIZE) / 2 + CELL_SIZE / 2;
        const z = offsetZ + ri * CELL_SIZE;
        return (
          <Text
            key={`row-label-${row}`}
            position={[offsetX - 1.0, 0.05, z]}
            fontSize={0.55}
            color="#64748B"
            anchorX="center"
            anchorY="middle"
            rotation={[-Math.PI / 2, 0, 0]}
            fontWeight="bold"
          >
            {String(row)}
          </Text>
        );
      })}

      {/* Grid border lines */}
      {[...Array(GRID_COLS.length + 1)].map((_, i) => {
        const offsetX = -(GRID_COLS.length * CELL_SIZE) / 2;
        const x = offsetX + i * CELL_SIZE;
        const totalD = GRID_ROWS.length * CELL_SIZE;
        return (
          <mesh key={`vline-${i}`} position={[x, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.04, totalD]} />
            <meshStandardMaterial color="#CBD5E1" />
          </mesh>
        );
      })}
      {[...Array(GRID_ROWS.length + 1)].map((_, i) => {
        const offsetZ = -(GRID_ROWS.length * CELL_SIZE) / 2;
        const z = offsetZ + i * CELL_SIZE;
        const totalW = GRID_COLS.length * CELL_SIZE;
        return (
          <mesh key={`hline-${i}`} position={[0, 0.01, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[totalW, 0.04]} />
            <meshStandardMaterial color="#CBD5E1" />
          </mesh>
        );
      })}
    </group>
  );
}

function RackBlock({
  rack,
  isSelected,
  onSelect,
}: {
  rack: RackWithPosition;
  isSelected: boolean;
  onSelect: (id: string) => void;
}) {
  // Safety: skip rendering if rack has no valid grid position
  if (!rack.grid_col || !rack.grid_row) return null;

  const { x, z } = cellCenter(rack.grid_col, rack.grid_row);
  const rackHeight = (rack.level_count || 1) * 0.5 + 0.3;
  const rackW = (rack.grid_col_span || 1) * CELL_SIZE - 0.3;
  const rackD = (rack.grid_row_span || 1) * CELL_SIZE - 0.3;
  const occupancyRatio = rack.occupied_cells / Math.max(rack.total_cells, 1);
  const barColor = occupancyRatio > 0.8 ? '#EF4444' : occupancyRatio > 0.4 ? '#F59E0B' : '#10B981';
  const bodyColor = isSelected ? '#2563EB' : '#94A3B8';

  // Offset center for multi-cell racks
  const offsetX = (((rack.grid_col_span || 1) - 1) * CELL_SIZE) / 2;
  const offsetZ = (((rack.grid_row_span || 1) - 1) * CELL_SIZE) / 2;

  return (
    <group
      position={[x + offsetX, 0, z + offsetZ]}
      rotation={[0, ((rack.rotation || 0) * Math.PI) / 180, 0]}
      onClick={(e) => { e.stopPropagation(); onSelect(rack.id); }}
    >
      {/* Main body */}
      <mesh position={[0, rackHeight / 2, 0]} castShadow>
        <boxGeometry args={[rackW, rackHeight, rackD]} />
        <meshStandardMaterial color={bodyColor} metalness={0.2} roughness={0.6} transparent opacity={0.9} />
      </mesh>

      {/* Shelf lines */}
      {Array.from({ length: rack.level_count }).map((_, i) => (
        <mesh key={i} position={[0, (i + 1) * 0.5 + 0.05, 0]}>
          <boxGeometry args={[rackW + 0.04, 0.04, rackD + 0.04]} />
          <meshStandardMaterial color={isSelected ? '#1D4ED8' : '#475569'} metalness={0.5} roughness={0.3} />
        </mesh>
      ))}

      {/* Occupancy bar bg */}
      <mesh position={[0, rackHeight + 0.08, 0]}>
        <boxGeometry args={[rackW * 0.75, 0.07, rackD * 0.1]} />
        <meshStandardMaterial color="#1E293B" />
      </mesh>
      {occupancyRatio > 0 && (
        <mesh position={[-(rackW * 0.75 / 2) * (1 - occupancyRatio), rackHeight + 0.08, 0]}>
          <boxGeometry args={[rackW * 0.75 * occupancyRatio, 0.08, rackD * 0.1]} />
          <meshStandardMaterial color={barColor} />
        </mesh>
      )}

      {/* Selected outline */}
      {isSelected && (
        <lineSegments>
          <edgesGeometry args={[new THREE.BoxGeometry(rackW + 0.15, rackHeight + 0.12, rackD + 0.15)]} />
          <lineBasicMaterial color="#FBBF24" linewidth={2} />
        </lineSegments>
      )}

      {/* Name label */}
      <Text
        position={[0, rackHeight + 0.35, 0]}
        fontSize={0.3}
        color={isSelected ? '#FBBF24' : '#0F172A'}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.025}
        outlineColor="#ffffff"
      >
        {rack.name}
      </Text>

      {/* Grid position label */}
      <Text
        position={[0, rackHeight + 0.65, 0]}
        fontSize={0.2}
        color={isSelected ? '#93C5FD' : '#475569'}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.015}
        outlineColor="#ffffff"
      >
        {`${rack.grid_col}${rack.grid_row}${rack.grid_col_span > 1 || rack.grid_row_span > 1 ? ` (${rack.grid_col_span}×${rack.grid_row_span})` : ''}`}
      </Text>

      {/* Cell usage */}
      <Text
        position={[0, rackHeight + 0.88, 0]}
        fontSize={0.17}
        color="#64748B"
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.01}
        outlineColor="#ffffff"
      >
        {`${rack.occupied_cells}/${rack.total_cells} ô`}
      </Text>
    </group>
  );
}

function PathLine({ path }: { path: WarehousePath }) {
  const gridPoints = (path.grid_points as { col: string; row: number }[]) || [];
  if (gridPoints.length < 2) return null;

  const worldPoints = gridPoints.map((gp) => {
    const { x, z } = cellCenter(gp.col, gp.row);
    return new THREE.Vector3(x, 0.08, z);
  });

  const curve = useMemo(() => {
    return new THREE.CatmullRomCurve3(worldPoints, false, 'catmullrom', 0.4);
  }, [gridPoints.map((p) => `${p.col}${p.row}`).join(',')]);

  const tubeGeo = useMemo(
    () => new THREE.TubeGeometry(curve, gridPoints.length * 12, 0.08, 8, false),
    [curve]
  );

  const arrows = useMemo(() => {
    const result = [];
    for (let t = 0.15; t <= 0.92; t += 0.2) {
      const pos = curve.getPoint(t);
      const tan = curve.getTangent(t);
      result.push({ pos, tan, t });
    }
    return result;
  }, [curve]);

  return (
    <group>
      <mesh geometry={tubeGeo}>
        <meshStandardMaterial color={path.color} metalness={0.1} roughness={0.7} />
      </mesh>
      {arrows.map(({ pos, tan, t }) => (
        <mesh key={t} position={[pos.x, 0.18, pos.z]} rotation={[Math.PI / 2, Math.atan2(tan.x, tan.z), 0]}>
          <coneGeometry args={[0.14, 0.28, 6]} />
          <meshStandardMaterial color={path.color} />
        </mesh>
      ))}
      {(() => {
        const mid = curve.getPoint(0.5);
        return (
          <Text
            position={[mid.x, 0.5, mid.z]}
            fontSize={0.28}
            color={path.color}
            anchorX="center"
            anchorY="middle"
            outlineWidth={0.025}
            outlineColor="#ffffff"
          >
            {path.name}
          </Text>
        );
      })()}
    </group>
  );
}

// Cell highlight (for path drawing hover)
function CellHighlight({
  col, row, color, opacity = 0.3,
}: { col: string; row: number; color: string; opacity?: number }) {
  const { x, z } = cellCenter(col, row);
  return (
    <mesh position={[x, 0.03, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[CELL_SIZE - 0.1, CELL_SIZE - 0.1]} />
      <meshStandardMaterial color={color} transparent opacity={opacity} />
    </mesh>
  );
}

export default function WarehouseMap3D({
  racks,
  paths,
  selectedRackId,
  onSelectRack,
  highlightCells,
  pathPoints,
}: {
  racks: RackWithPosition[];
  paths: WarehousePath[];
  selectedRackId: string | null;
  onSelectRack: (id: string | null) => void;
  highlightCells?: { col: string; row: number; color: string }[];
  pathPoints?: { col: string; row: number }[];
}) {
  const totalW = GRID_COLS.length * CELL_SIZE;
  const totalD = GRID_ROWS.length * CELL_SIZE;
  const camDist = Math.max(totalW, totalD) * 0.9;

  // Preview path line while drawing
  const previewPath = useMemo(() => {
    if (!pathPoints || pathPoints.length < 2) return null;
    const pts = pathPoints.map((p) => {
      const { x, z } = cellCenter(p.col, p.row);
      return new THREE.Vector3(x, 0.1, z);
    });
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
    return new THREE.TubeGeometry(curve, pathPoints.length * 10, 0.06, 8, false);
  }, [pathPoints?.map((p) => `${p.col}${p.row}`).join(',')]);

  return (
    <div style={{ width: '100%', height: '100%' }}>
      <Canvas
        shadows
        camera={{ position: [0, camDist * 0.9, camDist * 0.7], fov: 45 }}
        onPointerMissed={() => onSelectRack(null)}
      >
        <ambientLight intensity={0.75} />
        <directionalLight position={[20, 30, 15]} intensity={1.0} castShadow shadow-mapSize={[2048, 2048]} />
        <directionalLight position={[-15, 20, -10]} intensity={0.35} />

        <GridFloor />

        {/* Highlight cells (path drawing) */}
        {(highlightCells || []).map((h) => (
          <CellHighlight key={`${h.col}${h.row}`} col={h.col} row={h.row} color={h.color} />
        ))}

        {/* Path preview while drawing */}
        {previewPath && (
          <mesh geometry={previewPath}>
            <meshStandardMaterial color="#94A3B8" transparent opacity={0.6} />
          </mesh>
        )}

        {paths.map((p) => (
          <PathLine key={p.id} path={p} />
        ))}

        {racks.map((rack) => (
          <RackBlock
            key={rack.id}
            rack={rack}
            isSelected={selectedRackId === rack.id}
            onSelect={onSelectRack}
          />
        ))}

        <OrbitControls
          enablePan
          enableZoom
          enableRotate
          minPolarAngle={0.1}
          maxPolarAngle={Math.PI / 2.1}
        />
      </Canvas>
    </div>
  );
}
