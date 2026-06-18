import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Text, Environment } from '@react-three/drei';
import { useRef, useMemo, useState, useEffect } from 'react';
import { ZoomIn, ZoomOut, Hand, Rotate3d, RefreshCw } from 'lucide-react';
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
  active: '#38bdf8',   // Light Sky Blue (rgb(9, 80, 127) family)
  idle: '#64748b',     // Slate Grayish Blue (Neutral corporate)
  fault: '#ef4444',    // Bright Red
  offline: '#4b5563',  // Slate Gray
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
  numFloors,
}: {
  shaftX: number;
  floor: number;
  floorHeight: number;
  status: string;
  speed: number;
  doorFront: boolean;
  doorRear: boolean;
  label: string;
  numFloors: number;
}) {
  const cabRef = useRef<THREE.Group>(null);
  const cableRef = useRef<THREE.Mesh>(null);
  
  const targetY = floor * floorHeight + floorHeight / 2;
  const currentY = useRef(targetY);

  // Door animation states (lerping offsets)
  const currentFrontOffset = useRef(0);
  const targetFrontOffset = doorFront ? 0.22 : 0;

  const currentRearOffset = useRef(0);
  const targetRearOffset = doorRear ? 0.22 : 0;

  useFrame((_, delta) => {
    // Smooth floor transit physics
    currentY.current += (targetY - currentY.current) * Math.min(delta * 4.5, 1);
    
    // Smooth door sliding transitions
    currentFrontOffset.current += (targetFrontOffset - currentFrontOffset.current) * Math.min(delta * 7, 1);
    currentRearOffset.current += (targetRearOffset - currentRearOffset.current) * Math.min(delta * 7, 1);

    if (cabRef.current) {
      cabRef.current.position.y = currentY.current;
    }

    // Dynamic hoist cable scaling
    if (cableRef.current) {
      const topY = numFloors * floorHeight;
      const cableHeight = Math.max(0.1, topY - currentY.current);
      cableRef.current.scale.set(1, cableHeight, 1);
      cableRef.current.position.y = currentY.current + cableHeight / 2;
    }
  });

  const stateColor = STATUS_COLORS[status as keyof typeof STATUS_COLORS] || STATUS_COLORS.offline;

  return (
    <group position={[shaftX, 0, 0]}>
      {/* Dynamic Steel Hoist Cable */}
      <mesh ref={cableRef} position={[0, targetY, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 1, 4]} />
        <meshStandardMaterial color="#475569" metalness={0.9} roughness={0.4} />
      </mesh>

      {/* Elevator Cabin Group */}
      <group ref={cabRef} position={[0, targetY, 0]}>
        {/* Sleek Glass Cabin Enclosure */}
        <mesh>
          <boxGeometry args={[0.85, floorHeight * 0.8, 0.65]} />
          <meshStandardMaterial 
            color="#1e293b" 
            metalness={0.9} 
            roughness={0.05} 
            opacity={0.35} 
            transparent 
          />
        </mesh>

        {/* Steel Structural Framework (Corners) */}
        {/* Bottom Ring */}
        <mesh position={[0, -floorHeight * 0.4, 0]}>
          <boxGeometry args={[0.9, 0.04, 0.7]} />
          <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.2} />
        </mesh>
        {/* Top Ring */}
        <mesh position={[0, floorHeight * 0.4, 0]}>
          <boxGeometry args={[0.9, 0.04, 0.7]} />
          <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.2} />
        </mesh>

        {/* Dynamic Sliding Front Doors (Left / Right Panels) */}
        <group position={[0, 0, 0.33]}>
          {/* Left panel */}
          <mesh position={[-0.21 - currentFrontOffset.current, 0, 0]}>
            <boxGeometry args={[0.2, floorHeight * 0.68, 0.015]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.15} />
          </mesh>
          {/* Right panel */}
          <mesh position={[0.21 + currentFrontOffset.current, 0, 0]}>
            <boxGeometry args={[0.2, floorHeight * 0.68, 0.015]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.15} />
          </mesh>
          {/* Glowing Front Door Frame Indicators (Top, Left, Right) */}
          {/* Left jamb */}
          <mesh position={[-0.41, 0, 0.01]}>
            <boxGeometry args={[0.02, floorHeight * 0.68, 0.02]} />
            <meshStandardMaterial color={stateColor} emissive={stateColor} emissiveIntensity={doorFront ? 0.95 : 0.2} />
          </mesh>
          {/* Right jamb */}
          <mesh position={[0.41, 0, 0.01]}>
            <boxGeometry args={[0.02, floorHeight * 0.68, 0.02]} />
            <meshStandardMaterial color={stateColor} emissive={stateColor} emissiveIntensity={doorFront ? 0.95 : 0.2} />
          </mesh>
          {/* Top lintel */}
          <mesh position={[0, floorHeight * 0.34, 0.01]}>
            <boxGeometry args={[0.84, 0.02, 0.02]} />
            <meshStandardMaterial color={stateColor} emissive={stateColor} emissiveIntensity={doorFront ? 0.95 : 0.2} />
          </mesh>
        </group>

        {/* Dynamic Sliding Rear Doors (Left / Right Panels) */}
        <group position={[0, 0, -0.33]}>
          {/* Left panel */}
          <mesh position={[-0.21 - currentRearOffset.current, 0, 0]}>
            <boxGeometry args={[0.2, floorHeight * 0.68, 0.015]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.15} />
          </mesh>
          {/* Right panel */}
          <mesh position={[0.21 + currentRearOffset.current, 0, 0]}>
            <boxGeometry args={[0.2, floorHeight * 0.68, 0.015]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.15} />
          </mesh>
          {/* Glowing Rear Door Frame Indicators (Top, Left, Right) */}
          {/* Left jamb */}
          <mesh position={[-0.41, 0, -0.01]}>
            <boxGeometry args={[0.02, floorHeight * 0.68, 0.02]} />
            <meshStandardMaterial color={stateColor} emissive={stateColor} emissiveIntensity={doorRear ? 0.95 : 0.2} />
          </mesh>
          {/* Right jamb */}
          <mesh position={[0.41, 0, -0.01]}>
            <boxGeometry args={[0.02, floorHeight * 0.68, 0.02]} />
            <meshStandardMaterial color={stateColor} emissive={stateColor} emissiveIntensity={doorRear ? 0.95 : 0.2} />
          </mesh>
          {/* Top lintel */}
          <mesh position={[0, floorHeight * 0.34, -0.01]}>
            <boxGeometry args={[0.84, 0.02, 0.02]} />
            <meshStandardMaterial color={stateColor} emissive={stateColor} emissiveIntensity={doorRear ? 0.95 : 0.2} />
          </mesh>
        </group>

        {/* Top Glowing Status Arrow & Ring */}
        <mesh position={[0, floorHeight * 0.41, 0]}>
          <boxGeometry args={[0.7, 0.01, 0.5]} />
          <meshStandardMaterial 
            color={stateColor} 
            emissive={stateColor} 
            emissiveIntensity={status === 'active' ? 0.9 : 0.3} 
          />
        </mesh>

        {/* Cabin Label display tag */}
        <Text 
          position={[0, 0, 0.35]} 
          fontSize={0.13} 
          color="#ffffff" 
          anchorX="center" 
          anchorY="middle"
        >
          {label}
        </Text>
      </group>
    </group>
  );
}

function BuildingStructure({ numFloors, numShafts, floorHeight }: { numFloors: number; numShafts: number; floorHeight: number }) {
  const height = numFloors * floorHeight;
  const width = numShafts * 1.5 + 0.8;

  return (
    <group>
      {/* Modern Translucent Back Panel */}
      <mesh position={[0, height / 2, -0.45]}>
        <boxGeometry args={[width, height, 0.02]} />
        <meshStandardMaterial color="#0f172a" transparent opacity={0.65} metalness={0.9} roughness={0.2} />
      </mesh>

      {/* Side Steel Girders */}
      <mesh position={[-width / 2, height / 2, 0]}>
        <boxGeometry args={[0.06, height, 0.9]} />
        <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[width / 2, height / 2, 0]}>
        <boxGeometry args={[0.06, height, 0.9]} />
        <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
      </mesh>

      {/* Horizontal Floor Plates */}
      {Array.from({ length: numFloors + 1 }).map((_, i) => (
        <group key={i} position={[0, i * floorHeight, 0]}>
          <mesh>
            <boxGeometry args={[width, 0.04, 0.9]} />
            <meshStandardMaterial color="#0f172a" metalness={0.9} roughness={0.1} />
          </mesh>
          {/* Glowing Floor Edge wireframe */}
          <mesh position={[0, 0, 0.46]}>
            <boxGeometry args={[width, 0.01, 0.01]} />
            <meshStandardMaterial color="#1e293b" emissive="#0f172a" emissiveIntensity={0.2} />
          </mesh>
        </group>
      ))}

      {/* Intermediate Shaft Separator Wireframes */}
      {Array.from({ length: numShafts - 1 }).map((_, i) => (
        <mesh key={`shaft-${i}`} position={[(i + 1) * 1.5 - width / 2 + 0.4, height / 2, 0]}>
          <boxGeometry args={[0.02, height, 0.55]} />
          <meshStandardMaterial color="#334155" transparent opacity={0.4} metalness={0.8} roughness={0.3} />
        </mesh>
      ))}

      {/* Glowing Floor Level Indicator Labels */}
      {Array.from({ length: numFloors }).map((_, i) => (
        <Text 
          key={`fl-${i}`} 
          position={[-width / 2 - 0.4, i * floorHeight + floorHeight / 2, 0.3]} 
          fontSize={0.11} 
          color="#38bdf8"
          anchorX="center"
          anchorY="middle"
        >
          {i === 0 ? 'GF' : `F${i}`}
        </Text>
      ))}
    </group>
  );
}

interface SceneProps extends Building3DProps {
  controlsRef: React.RefObject<any>;
  controlMode: 'rotate' | 'pan';
}

function Scene({ group, elevators, liveData, controlsRef, controlMode }: SceneProps) {
  const floorHeight = 1.25;
  const numShafts = Math.max(elevators.length, 1);
  const width = numShafts * 1.5 + 0.8;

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

  const touches = useMemo(() => ({
    ONE: controlMode === 'pan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_PAN
  }), [controlMode]);

  const mouseButtons = useMemo(() => ({
    LEFT: controlMode === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: controlMode === 'pan' ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN
  }), [controlMode]);

  return (
    <>
      {/* Front-facing camera so we only show one side */}
      <PerspectiveCamera makeDefault position={[0, group.num_floors * floorHeight * 0.6, width * 2.0]} fov={42} />
      <OrbitControls
        ref={controlsRef}
        enablePan
        enableZoom
        /* Keep rotation constrained to a narrow "front" view */
        minAzimuthAngle={-Math.PI / 10}
        maxAzimuthAngle={Math.PI / 10}
        minDistance={3}
        maxDistance={25}
        maxPolarAngle={Math.PI / 2.05}
        target={[0, (group.num_floors * floorHeight) / 2, 0]}
        touches={touches}
        mouseButtons={mouseButtons}
      />
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 20, 10]} intensity={1.2} color="#bae6fd" castShadow />
      <pointLight position={[0, group.num_floors * floorHeight, 3]} intensity={0.8} color="#06b6d4" />
      <fog attach="fog" args={['#0a0f14', 12, 35]} />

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
          numFloors={group.num_floors}
        />
      ))}

      <Environment preset="night" />
    </>
  );
}

export default function Building3D({ group, elevators, liveData, className = '' }: Building3DProps) {
  const [controlMode, setControlMode] = useState<'rotate' | 'pan'>('rotate');
  const orbitControlsRef = useRef<any>(null);

  const handleZoomIn = () => {
    if (orbitControlsRef.current) {
      const controls = orbitControlsRef.current;
      const camera = controls.object;
      const direction = new THREE.Vector3().subVectors(controls.target, camera.position);
      camera.position.add(direction.multiplyScalar(0.15));
      controls.update();
    }
  };

  const handleZoomOut = () => {
    if (orbitControlsRef.current) {
      const controls = orbitControlsRef.current;
      const camera = controls.object;
      const direction = new THREE.Vector3().subVectors(camera.position, controls.target);
      camera.position.add(direction.multiplyScalar(0.15));
      controls.update();
    }
  };

  const handleReset = () => {
    if (orbitControlsRef.current) {
      orbitControlsRef.current.reset();
    }
  };

  const handleToggleMode = () => {
    setControlMode((prev) => (prev === 'rotate' ? 'pan' : 'rotate'));
  };

  const lastTouchTimeRef = useRef<number>(0);
  const handleTouchStart = () => {
    const now = Date.now();
    if (now - lastTouchTimeRef.current < 300) {
      handleReset();
    }
    lastTouchTimeRef.current = now;
  };

  return (
    <div 
      className={`relative rounded-xl overflow-hidden border border-white/5 shadow-2xl ${className}`} 
      style={{ background: 'linear-gradient(180deg, #090d12 0%, #0d1721 100%)' }}
      onDoubleClick={handleReset}
      onTouchStart={handleTouchStart}
    >
      <div className="absolute top-3 left-3 z-10 glass-panel px-3 py-1.5 text-xs font-semibold text-accent-teal flex items-center gap-2 border-accent-teal/20 bg-accent-teal/5">
        <div className="w-1.5 h-1.5 rounded-full bg-accent-teal animate-pulse" />
        {group.group_name} · {elevators.length} {elevators.length === 1 ? 'Elevator Shaft' : 'Elevator Shafts'}
      </div>

      {/* Camera Controls Overlay */}
      <div 
        className="absolute top-3 right-3 z-10 flex items-center gap-1"
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={handleZoomIn} className="w-8 h-8 rounded-lg glass-panel flex items-center justify-center text-white hover:border-accent-teal/50 bg-black/20" title="Zoom In">
          <ZoomIn size={14} />
        </button>
        <button onClick={handleZoomOut} className="w-8 h-8 rounded-lg glass-panel flex items-center justify-center text-white hover:border-accent-teal/50 bg-black/20" title="Zoom Out">
          <ZoomOut size={14} />
        </button>
        <button onClick={handleToggleMode} className={`w-8 h-8 rounded-lg glass-panel flex items-center justify-center transition-all ${controlMode === 'pan' ? 'text-accent-teal border-accent-teal/50 bg-accent-teal/10' : 'text-white hover:border-accent-teal/50 bg-black/20'}`} title={controlMode === 'pan' ? "Switch to Rotate Mode" : "Switch to Pan Mode"}>
          {controlMode === 'pan' ? <Hand size={14} /> : <Rotate3d size={14} />}
        </button>
        <button onClick={handleReset} className="w-8 h-8 rounded-lg glass-panel flex items-center justify-center text-white hover:border-accent-teal/50 bg-black/20" title="Reset View">
          <RefreshCw size={12} />
        </button>
      </div>

      <div className="absolute bottom-3 right-3 z-10 glass-panel px-2.5 py-1 text-[9px] text-gray-500 pointer-events-none">
        {controlMode === 'rotate' ? 'Scroll to Zoom · Drag to Rotate' : 'Scroll to Zoom · Drag to Pan'}
      </div>
      <Canvas shadows dpr={[1, 2]} style={{ height: '100%', minHeight: 400, touchAction: 'none' }}>
        <Scene group={group} elevators={elevators} liveData={liveData} controlsRef={orbitControlsRef} controlMode={controlMode} />
      </Canvas>
    </div>
  );
}
