import { useMemo, useRef, useState } from 'react';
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
  const offsetX = -(GRID_COLS.length * CELL_SIZE) / 2 + CELL_SIZE / 2;
  const offsetZ = -(GRID_ROWS.length * CELL_SIZE) / 2 + CELL_SIZE / 2;
  return {
    x: offsetX + ci * CELL_SIZE,
    z: offsetZ + ri * CELL_SIZE,
  };
}

// Interactive clickable grid cell
function InteractiveCell({
  col,
  row,
  isOccupied,
  isHighlighted,
  highlightColor,
  interactiveMode,
  onClick,
}: {
  col: string;
  row: number;
  isOccupied: boolean;
  isHighlighted: boolean;
  highlightColor?: string;
  interactiveMode: 'place' | 'path' | null;
  onClick?: (col: string, row: number) => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const ci = GRID_COLS.indexOf(col);
  const ri = row - 1;
  const isEven = (ci + ri) % 2 === 0;
  const { x, z } = cellCenter(col, row);

  const isClickable = interactiveMode ? (interactiveMode === 'path' || !isOccupied) : false;

  // Determine tile color
  let tileColor = isEven ? '#E2E8F0' : '#EEF2F7';
  if (isHighlighted) {
    tileColor = highlightColor || '#3B82F6';
  } else if (hovered && isClickable) {
    tileColor = interactiveMode === 'place' ? '#93C5FD' : '#6EE7B7';
  }

  const tileOpacity = isHighlighted ? 0.5 : (hovered && isClickable) ? 0.4 : 1;

  return (
    <mesh
      ref={meshRef}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[x, isHighlighted ? 0.04 : -0.01, z]}
      onPointerOver={(e) => {
        if (isClickable) {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'default';
      }}
      onClick={(e) => {
        if (isClickable && onClick) {
          e.stopPropagation();
          onClick(col, row);
        }
      }}
    >
      <planeGeometry args={[CELL_SIZE - 0.06, CELL_SIZE - 0.06]} />
      <meshStandardMaterial
        color={tileColor}
        roughness={0.95}
        transparent={isHighlighted || (hovered && isClickable) || undefined}
        opacity={tileOpacity}
      />
    </mesh>
  );
}

function GridFloor({
  occupiedCells,
  highlightCells,
  interactiveMode,
  onCellClick,
}: {
  occupiedCells: Set<string>;
  highlightCells: { col: string; row: number; color: string }[];
  interactiveMode: 'place' | 'path' | null;
  onCellClick?: (col: string, row: number) => void;
}) {
  const totalW = GRID_COLS.length * CELL_SIZE;
  const totalD = GRID_ROWS.length * CELL_SIZE;

  // Build highlight lookup
  const highlightMap = useMemo(() => {
    const m = new globalThis.Map<string, string>();
    for (const h of highlightCells) m.set(`${h.col}${h.row}`, h.color);
    return m;
  }, [highlightCells]);

  return (
    <group>
      {/* Base floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[totalW + 4, totalD + 4]} />
        <meshStandardMaterial color="#F1F5F9" roughness={0.9} />
      </mesh>

      {/* Interactive grid cell tiles */}
      {GRID_COLS.map((col) =>
        GRID_ROWS.map((row) => {
          const key = `${col}${row}`;
          const hlColor = highlightMap.get(key);
          return (
            <InteractiveCell
              key={`tile-${key}`}
              col={col}
              row={row}
              isOccupied={occupiedCells.has(key)}
              isHighlighted={!!hlColor}
              highlightColor={hlColor}
              interactiveMode={interactiveMode}
              onClick={onCellClick}
            />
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
  interactiveMode,
  onCellClick,
}: {
  rack: RackWithPosition;
  isSelected: boolean;
  onSelect: (id: string | null) => void;
  interactiveMode?: 'place' | 'path' | null;
  onCellClick?: (col: string, row: number) => void;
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

  // Determine if the rack is wider along X (width) or Z (depth) to place labels on the longer sides
  const isWiderThanDeep = rackW >= rackD;
  const frontPos: [number, number, number] = isWiderThanDeep
    ? [0, rackHeight / 2, rackD / 2 + 0.015]
    : [rackW / 2 + 0.015, rackHeight / 2, 0];
  const backPos: [number, number, number] = isWiderThanDeep
    ? [0, rackHeight / 2, -rackD / 2 - 0.015]
    : [-rackW / 2 - 0.015, rackHeight / 2, 0];

  const frontRot: [number, number, number] = isWiderThanDeep
    ? [0, 0, 0]
    : [0, Math.PI / 2, 0];
  const backRot: [number, number, number] = isWiderThanDeep
    ? [0, Math.PI, 0]
    : [0, -Math.PI / 2, 0];

  return (
    <group
      position={[x + offsetX, 0, z + offsetZ]}
      rotation={[0, ((rack.rotation || 0) * Math.PI) / 180, 0]}
      onClick={(e) => {
        e.stopPropagation();
        if (interactiveMode === 'path') {
          onCellClick?.(rack.grid_col, rack.grid_row);
        } else {
          onSelect(rack.id);
        }
      }}
      onPointerOver={(e) => {
        if (interactiveMode === 'path') {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={() => {
        if (interactiveMode === 'path') {
          document.body.style.cursor = 'default';
        }
      }}
    >
      {/* Main body */}
      <mesh position={[0, rackHeight / 2, 0]} castShadow>
        <boxGeometry args={[rackW, rackHeight, rackD]} />
        <meshStandardMaterial color={bodyColor} metalness={0.2} roughness={0.6} transparent opacity={0.9} />
      </mesh>

      {/* Front and Back indicators */}
      <Text
        position={frontPos}
        rotation={frontRot}
        fontSize={0.22}
        color="#475569"
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.02}
        outlineColor="#ffffff"
        fontWeight="bold"
      >
        MẶT TRƯỚC
      </Text>
      <Text
        position={backPos}
        rotation={backRot}
        fontSize={0.22}
        color="#10B981"
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.02}
        outlineColor="#ffffff"
        fontWeight="bold"
      >
        LẤY HÀNG (MẶT SAU)
      </Text>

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
        {`${rack.grid_col}${rack.grid_row}${(rack.grid_col_span || 1) > 1 || (rack.grid_row_span || 1) > 1 ? ` (${rack.grid_col_span}×${rack.grid_row_span})` : ''}`}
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

// Path waypoint numbers displayed on the 3D map
function PathWaypoints({
  points,
  color,
}: {
  points: { col: string; row: number }[];
  color: string;
}) {
  return (
    <group>
      {points.map((p, i) => {
        const { x, z } = cellCenter(p.col, p.row);
        return (
          <group key={`wp-${i}`}>
            {/* Circle marker */}
            <mesh position={[x, 0.06, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.5, 24]} />
              <meshStandardMaterial color={color} transparent opacity={0.7} />
            </mesh>
            {/* Number label */}
            <Text
              position={[x, 0.6, z]}
              fontSize={0.45}
              color={color}
              anchorX="center"
              anchorY="middle"
              outlineWidth={0.04}
              outlineColor="#ffffff"
              fontWeight="bold"
            >
              {String(i + 1)}
            </Text>
          </group>
        );
      })}
    </group>
  );
}

// Cell highlight (for placement preview / path drawing)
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
  pathColor,
  interactiveMode,
  onCellClick,
  occupiedCells,
}: {
  racks: RackWithPosition[];
  paths: WarehousePath[];
  selectedRackId: string | null;
  onSelectRack: (id: string | null) => void;
  highlightCells?: { col: string; row: number; color: string }[];
  pathPoints?: { col: string; row: number }[];
  pathColor?: string;
  interactiveMode?: 'place' | 'path' | null;
  onCellClick?: (col: string, row: number) => void;
  occupiedCells?: Set<string>;
}) {
  const totalW = GRID_COLS.length * CELL_SIZE;
  const totalD = GRID_ROWS.length * CELL_SIZE;
  const camDist = Math.max(totalW, totalD) * 0.9;

  const safeOccupied = useMemo(() => occupiedCells || new Set<string>(), [occupiedCells]);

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

        <GridFloor
          occupiedCells={safeOccupied}
          highlightCells={highlightCells || []}
          interactiveMode={interactiveMode || null}
          onCellClick={onCellClick}
        />

        {/* Highlight cells (placement preview) */}
        {(highlightCells || []).map((h) => (
          <CellHighlight key={`hl-${h.col}${h.row}`} col={h.col} row={h.row} color={h.color} />
        ))}

        {/* Path preview while drawing */}
        {previewPath && (
          <mesh geometry={previewPath}>
            <meshStandardMaterial color={pathColor || '#94A3B8'} transparent opacity={0.6} />
          </mesh>
        )}

        {/* Path waypoint numbers */}
        {pathPoints && pathPoints.length > 0 && (
          <PathWaypoints points={pathPoints} color={pathColor || '#10B981'} />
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
            interactiveMode={interactiveMode}
            onCellClick={onCellClick}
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
