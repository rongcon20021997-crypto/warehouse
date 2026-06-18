import { useState, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Text } from '@react-three/drei';

function RackStructure({
  aisles,
  levels,
  cells,
  occupiedCells,
  onCellClick,
  hoveredCell,
  setHoveredCell,
}: {
  aisles: number;
  levels: number;
  cells: number;
  occupiedCells: Set<string>;
  onCellClick?: (aisle: number, level: number, cell: number) => void;
  hoveredCell: string | null;
  setHoveredCell: (key: string | null) => void;
}) {
  const frameThickness = 0.08;
  const shelfDepth = 1.2;
  const shelfWidth = 0.8;
  const levelHeight = 0.6;
  const aisleSpacing = 1.5;
  const cellWidth = shelfWidth / cells;

  const structure = useMemo(() => {
    const parts: React.ReactNode[] = [];
    const rackHeight = levels * levelHeight + 0.2;

    // Side frames
    for (let a = 0; a < aisles; a++) {
      const x = (a - (aisles - 1) / 2) * aisleSpacing;
      // Left vertical post
      parts.push(
        <mesh key={`post-l-${a}`} position={[x - shelfDepth / 2, rackHeight / 2, 0]}>
          <boxGeometry args={[frameThickness, rackHeight, frameThickness]} />
          <meshStandardMaterial color="#374151" metalness={0.6} roughness={0.3} />
        </mesh>
      );
      // Right vertical post
      parts.push(
        <mesh key={`post-r-${a}`} position={[x + shelfDepth / 2, rackHeight / 2, 0]}>
          <boxGeometry args={[frameThickness, rackHeight, frameThickness]} />
          <meshStandardMaterial color="#374151" metalness={0.6} roughness={0.3} />
        </mesh>
      );
    }

    // Horizontal beams (front/back per level)
    for (let a = 0; a < aisles; a++) {
      const x = (a - (aisles - 1) / 2) * aisleSpacing;
      for (let l = 0; l <= levels; l++) {
        const y = l * levelHeight + 0.1;
        // Front beam
        parts.push(
          <mesh key={`beam-f-${a}-${l}`} position={[x - shelfDepth / 2, y, 0]}>
            <boxGeometry args={[frameThickness, frameThickness, shelfDepth + frameThickness]} />
            <meshStandardMaterial color="#4B5563" metalness={0.7} roughness={0.2} />
          </mesh>
        );
        // Back beam
        parts.push(
          <mesh key={`beam-b-${a}-${l}`} position={[x + shelfDepth / 2, y, 0]}>
            <boxGeometry args={[frameThickness, frameThickness, shelfDepth + frameThickness]} />
            <meshStandardMaterial color="#4B5563" metalness={0.7} roughness={0.2} />
          </mesh>
        );
      }
    }

    // Crossbars between aisles
    for (let a = 0; a < aisles - 1; a++) {
      const x1 = (a - (aisles - 1) / 2) * aisleSpacing;
      const x2 = ((a + 1) - (aisles - 1) / 2) * aisleSpacing;
      const beamLen = Math.abs(x2 - x1) - shelfDepth;
      for (let l = 0; l <= levels; l++) {
        const y = l * levelHeight + 0.1;
        // Front crossbar
        parts.push(
          <mesh key={`cross-f-${a}-${l}`} position={[x1 + shelfDepth / 2 + beamLen / 2, y, -shelfDepth / 2 + 0.02]}>
            <boxGeometry args={[beamLen, frameThickness / 2, frameThickness / 2]} />
            <meshStandardMaterial color="#4B5563" metalness={0.7} roughness={0.2} />
          </mesh>
        );
        // Back crossbar
        parts.push(
          <mesh key={`cross-b-${a}-${l}`} position={[x1 + shelfDepth / 2 + beamLen / 2, y, shelfDepth / 2 - 0.02]}>
            <boxGeometry args={[beamLen, frameThickness / 2, frameThickness / 2]} />
            <meshStandardMaterial color="#4B5563" metalness={0.7} roughness={0.2} />
          </mesh>
        );
      }
    }

    // Shelf boards and cells
    for (let a = 0; a < aisles; a++) {
      const x = (a - (aisles - 1) / 2) * aisleSpacing;
      for (let l = 0; l < levels; l++) {
        const y = l * levelHeight + 0.1 + levelHeight / 2;
        // Shelf board
        parts.push(
          <mesh key={`shelf-${a}-${l}`} position={[x, y, 0]}>
            <boxGeometry args={[shelfDepth, 0.03, shelfWidth]} />
            <meshStandardMaterial color="#9CA3AF" metalness={0.5} roughness={0.4} />
          </mesh>
        );
        // Cells
        for (let c = 0; c < cells; c++) {
          const z = (c - (cells - 1) / 2) * cellWidth;
          const cellKey = `${a}-${l}-${c}`;
          const isOccupied = occupiedCells.has(cellKey);
          const isHovered = hoveredCell === cellKey;
          const cellColor = isOccupied ? '#EF4444' : isHovered ? '#60A5FA' : '#D1D5DB';
          const cellOpacity = isHovered ? 0.8 : 0.5;
          parts.push(
            <mesh
              key={`cell-${a}-${l}-${c}`}
              position={[x, y + 0.05, z]}
              onClick={(e) => {
                e.stopPropagation();
                onCellClick?.(a + 1, l + 1, c + 1);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredCell(cellKey);
              }}
              onPointerOut={() => setHoveredCell(null)}
            >
              <boxGeometry args={[shelfDepth - 0.1, 0.15, cellWidth - 0.05]} />
              <meshStandardMaterial color={cellColor} transparent opacity={cellOpacity} />
            </mesh>
          );
          if (isOccupied) {
            parts.push(
              <Text
                key={`label-${a}-${l}-${c}`}
                position={[x, y + 0.2, z]}
                fontSize={0.1}
                color="white"
                anchorX="center"
                anchorY="middle"
              >
                {`A${a + 1}-T${l + 1}-O${c + 1}`}
              </Text>
            );
          }
        }
      }
    }

    // Aisle labels
    for (let a = 0; a < aisles; a++) {
      const x = (a - (aisles - 1) / 2) * aisleSpacing;
      parts.push(
        <Text
          key={`aisle-label-${a}`}
          position={[x, levels * levelHeight + 0.5, 0]}
          fontSize={0.15}
          color="#1F2937"
          anchorX="center"
          anchorY="middle"
        >
          {`Dãy ${a + 1}`}
        </Text>
      );
    }

    return parts;
  }, [aisles, levels, cells, occupiedCells, hoveredCell, onCellClick, setHoveredCell]);

  return <group>{structure}</group>;
}

export default function Rack3D({
  aisles = 3,
  levels = 4,
  cells = 5,
  occupiedCells = new Set<string>(),
  onCellClick,
  height = 400,
}: {
  aisles?: number;
  levels?: number;
  cells?: number;
  occupiedCells?: Set<string>;
  onCellClick?: (aisle: number, level: number, cell: number) => void;
  height?: number;
}) {
  const [hoveredCell, setHoveredCell] = useState<string | null>(null);
  const totalWidth = aisles * 1.5;
  const totalHeight = levels * 0.6 + 1;
  const cameraDistance = Math.max(totalWidth, totalHeight) * 1.8;

  return (
    <div style={{ width: '100%', height: `${height}px` }}>
      <Canvas camera={{ position: [cameraDistance, cameraDistance * 0.6, cameraDistance], fov: 45 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[10, 10, 5]} intensity={0.8} castShadow />
        <directionalLight position={[-5, 8, -3]} intensity={0.4} />
        <RackStructure
          aisles={aisles}
          levels={levels}
          cells={cells}
          occupiedCells={occupiedCells}
          onCellClick={onCellClick}
          hoveredCell={hoveredCell}
          setHoveredCell={setHoveredCell}
        />
        <OrbitControls enablePan={true} enableZoom={true} enableRotate={true} />
        <gridHelper args={[20, 20, '#E5E7EB', '#E5E7EB']} position={[0, 0, 0]} />
      </Canvas>
    </div>
  );
}
