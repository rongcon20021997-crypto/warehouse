import { useState, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Text } from '@react-three/drei';

function TrolleyStructure({
  levels,
  bins,
  occupiedBins,
  onBinClick,
  hoveredBin,
  setHoveredBin,
}: {
  levels: number;
  bins: number;
  occupiedBins: Set<string>;
  onBinClick?: (level: number, bin: number) => void;
  hoveredBin: string | null;
  setHoveredBin: (key: string | null) => void;
}) {
  const frameThickness = 0.06;
  const trolleyWidth = 1.0;
  const trolleyDepth = 0.6;
  const levelHeight = 0.5;
  const binWidth = trolleyWidth / bins;
  const baseHeight = 0.15;
  const wheelRadius = 0.08;
  const wheelHeight = 0.05;
  const handleHeight = 0.3;
  const handleWidth = 0.04;

  const structure = useMemo(() => {
    const parts: React.ReactNode[] = [];
    const totalHeight = levels * levelHeight + baseHeight + wheelHeight * 2;

    // Wheels
    const wheelPositions = [
      [-trolleyDepth / 2 + 0.1, wheelHeight, -trolleyWidth / 2 + 0.1],
      [trolleyDepth / 2 - 0.1, wheelHeight, -trolleyWidth / 2 + 0.1],
      [-trolleyDepth / 2 + 0.1, wheelHeight, trolleyWidth / 2 - 0.1],
      [trolleyDepth / 2 - 0.1, wheelHeight, trolleyWidth / 2 - 0.1],
    ];
    wheelPositions.forEach((pos, i) => {
      parts.push(
        <group key={`wheel-${i}`} position={pos as [number, number, number]}>
          {/* Wheel */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[wheelRadius, wheelRadius, wheelHeight, 16]} />
            <meshStandardMaterial color="#1F2937" metalness={0.3} roughness={0.7} />
          </mesh>
          {/* Wheel mount */}
          <mesh position={[0, wheelHeight / 2 + 0.02, 0]}>
            <boxGeometry args={[0.06, 0.06, 0.06]} />
            <meshStandardMaterial color="#4B5563" metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      );
    });

    // Base platform
    parts.push(
      <mesh key="base" position={[0, wheelHeight * 2 + baseHeight / 2, 0]}>
        <boxGeometry args={[trolleyDepth, baseHeight, trolleyWidth]} />
        <meshStandardMaterial color="#374151" metalness={0.5} roughness={0.4} />
      </mesh>
    );

    // Corner posts
    const postPositions = [
      [-trolleyDepth / 2 + frameThickness, 0, -trolleyWidth / 2 + frameThickness],
      [trolleyDepth / 2 - frameThickness, 0, -trolleyWidth / 2 + frameThickness],
      [-trolleyDepth / 2 + frameThickness, 0, trolleyWidth / 2 - frameThickness],
      [trolleyDepth / 2 - frameThickness, 0, trolleyWidth / 2 - frameThickness],
    ];
    postPositions.forEach((pos, i) => {
      parts.push(
        <mesh key={`post-${i}`} position={[pos[0], totalHeight / 2 + wheelHeight * 2, pos[2]]}>
          <boxGeometry args={[frameThickness, totalHeight, frameThickness]} />
          <meshStandardMaterial color="#374151" metalness={0.6} roughness={0.3} />
        </mesh>
      );
    });

    // Handle on top back
    const handleY = totalHeight + wheelHeight * 2 - handleHeight / 2;
    parts.push(
      <mesh key="handle-bar" position={[trolleyDepth / 2 - frameThickness, handleY, 0]}>
        <boxGeometry args={[frameThickness, handleHeight, trolleyWidth - 0.1]} />
        <meshStandardMaterial color="#374151" metalness={0.6} roughness={0.3} />
      </mesh>
    );
    // Handle grip
    parts.push(
      <mesh key="handle-grip" position={[trolleyDepth / 2 - frameThickness + 0.05, handleY, 0]}>
        <boxGeometry args={[0.05, handleHeight + 0.02, trolleyWidth - 0.05]} />
        <meshStandardMaterial color="#1F2937" metalness={0.2} roughness={0.8} />
      </mesh>
    );

    // Shelves and bins
    for (let l = 0; l < levels; l++) {
      const y = wheelHeight * 2 + baseHeight + (l + 0.5) * levelHeight;
      // Shelf board
      parts.push(
        <mesh key={`shelf-${l}`} position={[0, y, 0]}>
          <boxGeometry args={[trolleyDepth - 0.02, 0.03, trolleyWidth - 0.02]} />
          <meshStandardMaterial color="#6B7280" metalness={0.5} roughness={0.4} />
        </mesh>
      );
      // Side railings
      parts.push(
        <mesh key={`rail-l-${l}`} position={[0, y + levelHeight / 2 - 0.05, -trolleyWidth / 2 + frameThickness]}>
          <boxGeometry args={[trolleyDepth - 0.02, 0.04, frameThickness]} />
          <meshStandardMaterial color="#4B5563" metalness={0.6} roughness={0.3} />
        </mesh>
      );
      parts.push(
        <mesh key={`rail-r-${l}`} position={[0, y + levelHeight / 2 - 0.05, trolleyWidth / 2 - frameThickness]}>
          <boxGeometry args={[trolleyDepth - 0.02, 0.04, frameThickness]} />
          <meshStandardMaterial color="#4B5563" metalness={0.6} roughness={0.3} />
        </mesh>
      );
      // Back railing
      parts.push(
        <mesh key={`rail-back-${l}`} position={[-trolleyDepth / 2 + frameThickness, y + levelHeight / 2 - 0.05, 0]}>
          <boxGeometry args={[frameThickness, 0.04, trolleyWidth - 0.06]} />
          <meshStandardMaterial color="#4B5563" metalness={0.6} roughness={0.3} />
        </mesh>
      );

      // Bins
      for (let b = 0; b < bins; b++) {
        const z = (b - (bins - 1) / 2) * binWidth;
        const binKey = `${l}-${b}`;
        const isOccupied = occupiedBins.has(binKey);
        const isHovered = hoveredBin === binKey;
        const binColor = isOccupied ? '#EF4444' : isHovered ? '#60A5FA' : '#D1D5DB';
        const binOpacity = isHovered ? 0.8 : 0.5;
        parts.push(
          <mesh
            key={`bin-${l}-${b}`}
            position={[0, y + 0.05, z]}
            onClick={(e) => {
              e.stopPropagation();
              onBinClick?.(l + 1, b + 1);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredBin(binKey);
            }}
            onPointerOut={() => setHoveredBin(null)}
          >
            <boxGeometry args={[trolleyDepth - 0.15, 0.12, binWidth - 0.05]} />
            <meshStandardMaterial color={binColor} transparent opacity={binOpacity} />
          </mesh>
        );
        if (isOccupied) {
          parts.push(
            <Text
              key={`label-${l}-${b}`}
              position={[0, y + 0.18, z]}
              fontSize={0.08}
              color="white"
              anchorX="center"
              anchorY="middle"
            >
              {`T${l + 1}-R${b + 1}`}
            </Text>
          );
        }
      }
    }

    // Level labels on the left side
    for (let l = 0; l < levels; l++) {
      const y = wheelHeight * 2 + baseHeight + (l + 0.5) * levelHeight;
      parts.push(
        <Text
          key={`level-label-${l}`}
          position={[-trolleyDepth / 2 - 0.25, y + 0.05, 0]}
          fontSize={0.12}
          color="#1F2937"
          anchorX="center"
          anchorY="middle"
          rotation={[0, 0, 0]}
        >
          {`Tầng ${l + 1}`}
        </Text>
      );
    }

    return parts;
  }, [levels, bins, occupiedBins, hoveredBin, onBinClick, setHoveredBin]);

  return <group>{structure}</group>;
}

export default function Trolley3D({
  levels = 3,
  bins = 4,
  occupiedBins = new Set<string>(),
  onBinClick,
  height = 400,
}: {
  levels?: number;
  bins?: number;
  occupiedBins?: Set<string>;
  onBinClick?: (level: number, bin: number) => void;
  height?: number;
}) {
  const [hoveredBin, setHoveredBin] = useState<string | null>(null);
  const totalHeight = levels * 0.5 + 0.5;
  const cameraDistance = Math.max(2, totalHeight) * 1.8;

  return (
    <div style={{ width: '100%', height: `${height}px` }}>
      <Canvas camera={{ position: [cameraDistance, cameraDistance * 0.6, cameraDistance], fov: 45 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[10, 10, 5]} intensity={0.8} castShadow />
        <directionalLight position={[-5, 8, -3]} intensity={0.4} />
        <TrolleyStructure
          levels={levels}
          bins={bins}
          occupiedBins={occupiedBins}
          onBinClick={onBinClick}
          hoveredBin={hoveredBin}
          setHoveredBin={setHoveredBin}
        />
        <OrbitControls enablePan={true} enableZoom={true} enableRotate={true} />
        <gridHelper args={[10, 10, '#E5E7EB', '#E5E7EB']} position={[0, 0, 0]} />
      </Canvas>
    </div>
  );
}
