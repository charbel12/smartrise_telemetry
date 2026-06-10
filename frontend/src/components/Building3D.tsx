import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Text, Environment } from '@react-three/drei';
import { useRef, useMemo } from 'react';
import * as THREE from 'three';
import type { Elevator, Group } from '../types';
import { getElevatorStatus } from '../types';

interface Building3DProps {
  group: Group;
  elevators: Elevator[];
  liveData?: Record<string, Partial<Elevator['data']>>;
  className?: string;
}

const STATUS_COLORS = {
  active: '#2dd4bf',
  idle: '#34d399',
  fault: '#f87171',
  offline: '#6b7280',
};

function ElevatorCab({
  shaftX,
  floor,
  floorHeight,
  status,
  speed,
  doorFront,
  doorRear,
  label,
}: {
  shaftX: number;
  floor: number;
  floorHeight: number;
  status: string;
  speed: number;
  doorFront: boolean;
  doorRear: boolean;
  label: string;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const targetY = floor * floorHeight + floorHeight / 2;
  const currentY = useRef(targetY);

  useFrame((_, delta) => {
    currentY.current += (targetY - currentY.current) * Math.min(delta * 4, 1);
    if (groupRef.current) {
      groupRef.current.position.y = currentY.current;
    }
  });

  const color = STATUS_COLORS[status as keyof typeof STATUS_COLORS] || STATUS_COLORS.offline;
  const frontWidth = doorFront ? 0.35 : 0.05;
  const rearWidth = doorRear ? 0.35 : 0.05;

  return (
    <group position={[shaftX, 0, 0]}>
      <group ref={groupRef} position={[0, targetY, 0]}>
        <mesh>
          <boxGeometry args={[0.9, floorHeight * 0.85, 0.7]} />
          <meshStandardMaterial color={color} metalness={0.6} roughness={0.3} emissive={color} emissiveIntensity={0.15} />
        </mesh>
        <mesh position={[-frontWidth / 2 - 0.1, 0, 0.36]}>
          <boxGeometry args={[frontWidth, floorHeight * 0.7, 0.04]} />
          <meshStandardMaterial color="#2dd4bf" metalness={0.8} roughness={0.2} opacity={doorFront ? 1 : 0.4} transparent />
        </mesh>
        <mesh position={[rearWidth / 2 + 0.1, 0, -0.36]}>
          <boxGeometry args={[rearWidth, floorHeight * 0.7, 0.04]} />
          <meshStandardMaterial color="#22d3ee" metalness={0.8} roughness={0.2} opacity={doorRear ? 1 : 0.4} transparent />
        </mesh>
        {speed > 0 && (
          <mesh position={[0, floorHeight * 0.5, 0.4]}>
            <coneGeometry args={[0.08, 0.15, 4]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} />
          </mesh>
        )}
        <Text position={[0, 0, 0.5]} fontSize={0.12} color="#fff" anchorX="center">
          {label}
        </Text>
      </group>
    </group>
  );
}

function BuildingStructure({ numFloors, numShafts, floorHeight }: { numFloors: number; numShafts: number; floorHeight: number }) {
  const height = numFloors * floorHeight;
  const width = numShafts * 1.5 + 1;

  return (
    <group>
      <mesh position={[0, height / 2, -0.5]}>
        <boxGeometry args={[width, height, 0.1]} />
        <meshStandardMaterial color="#0f1720" transparent opacity={0.6} />
      </mesh>
      <mesh position={[-width / 2, height / 2, 0]}>
        <boxGeometry args={[0.08, height, 1.2]} />
        <meshStandardMaterial color="#141e2b" transparent opacity={0.5} />
      </mesh>
      {Array.from({ length: numFloors + 1 }).map((_, i) => (
        <mesh key={i} position={[0, i * floorHeight, 0]}>
          <boxGeometry args={[width, 0.06, 1.2]} />
          <meshStandardMaterial color="#1e293b" metalness={0.3} roughness={0.7} />
        </mesh>
      ))}
      {Array.from({ length: numShafts - 1 }).map((_, i) => (
        <mesh key={`shaft-${i}`} position={[(i + 1) * 1.5 - width / 2 + 0.75, height / 2, 0]}>
          <boxGeometry args={[0.04, height, 0.8]} />
          <meshStandardMaterial color="#1a2535" transparent opacity={0.7} />
        </mesh>
      ))}
      {Array.from({ length: numFloors }).map((_, i) => (
        <Text key={`fl-${i}`} position={[-width / 2 - 0.3, i * floorHeight + floorHeight / 2, 0.5]} fontSize={0.1} color="#64748b">
          {i === 0 ? 'G' : String(i)}
        </Text>
      ))}
    </group>
  );
}

function Scene({ group, elevators, liveData }: Building3DProps) {
  const floorHeight = 1.2;
  const numShafts = Math.max(elevators.length, 1);
  const width = numShafts * 1.5 + 1;

  const enriched = useMemo(
    () =>
      [...elevators]
        .sort((a, b) => a.dad_car_id - b.dad_car_id)
        .map((e) => {
          const live = liveData?.[e.elevator_id];
          const data = live ? { ...e.data, ...live } : e.data;
          return { ...e, data, status: getElevatorStatus({ ...e, data: data as Elevator['data'] }) };
        }),
    [elevators, liveData],
  );

  return (
    <>
      <PerspectiveCamera makeDefault position={[width * 1.2, group.num_floors * floorHeight * 0.6, width * 1.5]} fov={45} />
      <OrbitControls
        enablePan
        enableZoom
        minDistance={3}
        maxDistance={30}
        maxPolarAngle={Math.PI / 2.1}
        target={[0, (group.num_floors * floorHeight) / 2, 0]}
      />
      <ambientLight intensity={0.3} />
      <directionalLight position={[5, 10, 5]} intensity={0.8} color="#a5f3fc" />
      <pointLight position={[0, group.num_floors * floorHeight, 2]} intensity={0.5} color="#2dd4bf" />
      <fog attach="fog" args={['#0a0f14', 15, 40]} />

      <BuildingStructure numFloors={group.num_floors} numShafts={numShafts} floorHeight={floorHeight} />

      {enriched.map((e, i) => (
        <ElevatorCab
          key={e.elevator_id}
          shaftX={(i - (numShafts - 1) / 2) * 1.5}
          floor={e.data?.current_landing ?? 0}
          floorHeight={floorHeight}
          status={e.status}
          speed={e.data?.speed ?? 0}
          doorFront={e.data?.door_front ?? false}
          doorRear={e.data?.door_rear ?? false}
          label={e.label}
        />
      ))}

      <Environment preset="night" />
    </>
  );
}

export default function Building3D({ group, elevators, liveData, className = '' }: Building3DProps) {
  return (
    <div className={`relative rounded-xl overflow-hidden ${className}`} style={{ background: 'linear-gradient(180deg, #0a0f14 0%, #0f1a24 100%)' }}>
      <div className="absolute top-3 left-3 z-10 glass-panel px-3 py-1.5 text-xs text-accent-teal">
        {group.group_name} — {elevators.length} car{elevators.length !== 1 ? 's' : ''}
      </div>
      <div className="absolute bottom-3 right-3 z-10 glass-panel px-2 py-1 text-[10px] text-gray-500">
        Scroll to zoom · Drag to rotate
      </div>
      <Canvas shadows dpr={[1, 2]} style={{ height: '100%', minHeight: 400 }}>
        <Scene group={group} elevators={elevators} liveData={liveData} />
      </Canvas>
    </div>
  );
}
