import React, { useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { KeyboardControls, Text } from '@react-three/drei';
import { CuboidCollider, Physics, RigidBody } from '@react-three/rapier';
import { Leva } from 'leva';
import { CharacterController } from './upstream/components/CharacterController';
import { IsometricCamera } from './upstream/camera/IsometricCamera';
import { CameraProvider } from './upstream/contexts/CameraContext';
import { MobileControlsProvider, useMobileControls } from './upstream/contexts/MobileControlsContext';
import { SmoothedPositionProvider } from './upstream/contexts/SmoothedPositionContext';

export const CAMPUS_PORTALS = [
  { id: 'lost', label: 'LOST ITEMS', href: '/lost', position: [-7, 0, -6], color: '#bc7855' },
  { id: 'found', label: 'FOUND ITEMS', href: '/found', position: [7, 0, -6], color: '#2b8079' },
  { id: 'matched', label: 'MATCHED', href: '/matched', position: [-7, 0, 6], color: '#657da4' },
  { id: 'reports', label: 'MY REPORTS', href: '/my-reports', position: [7, 0, 6], color: '#9a7950' },
];

const KEY_MAP = [
  { name: 'forward', keys: ['ArrowUp', 'w', 'W'] },
  { name: 'backward', keys: ['ArrowDown', 's', 'S'] },
  { name: 'left', keys: ['ArrowLeft', 'a', 'A'] },
  { name: 'right', keys: ['ArrowRight', 'd', 'D'] },
  { name: 'jump', keys: ['Space'] },
  { name: 'sprint', keys: ['ShiftLeft', 'ShiftRight'] },
];

function CourtyardGround() {
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[22, 0.5, 22]} position={[0, -0.5, 0]} friction={1} />
        <CuboidCollider args={[22, 1.5, 0.5]} position={[0, 1, -22]} />
        <CuboidCollider args={[22, 1.5, 0.5]} position={[0, 1, 22]} />
        <CuboidCollider args={[0.5, 1.5, 22]} position={[-22, 1, 0]} />
        <CuboidCollider args={[0.5, 1.5, 22]} position={[22, 1, 0]} />
      </RigidBody>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.025, 0]} receiveShadow>
        <planeGeometry args={[44, 44]} />
        <meshStandardMaterial color="#d8e3d8" roughness={0.96} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]}>
        <ringGeometry args={[3.8, 4.05, 64]} />
        <meshBasicMaterial color="#a9bdb1" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[1.1, 25]} />
        <meshStandardMaterial color="#c4d1c7" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.009, 0]}>
        <planeGeometry args={[25, 1.1]} />
        <meshStandardMaterial color="#c4d1c7" roughness={1} />
      </mesh>
    </>
  );
}

function CampusPortal({ portal, onSelect }) {
  return (
    <group position={portal.position} onClick={() => onSelect(portal)}>
      <mesh position={[0, 1.55, 0]} castShadow>
        <torusGeometry args={[1.1, 0.095, 14, 48]} />
        <meshStandardMaterial color={portal.color} emissive={portal.color} emissiveIntensity={0.28} metalness={0.18} roughness={0.32} />
      </mesh>
      <mesh position={[0, 1.55, -0.055]}>
        <circleGeometry args={[1.02, 48]} />
        <meshBasicMaterial color={portal.color} transparent opacity={0.12} />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.35, 1.35, 0.12, 40]} />
        <meshStandardMaterial color="#f9f5eb" roughness={0.65} />
      </mesh>
      <Text position={[0, 3.08, 0.02]} fontSize={0.34} maxWidth={3.6} color="#1b3b3f" anchorX="center" anchorY="middle" outlineColor="#f8f0e9" outlineWidth={0.025}>
        {portal.label}
      </Text>
      <Text position={[0, 0.17, 1.5]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.25} color="#1b3b3f" anchorX="center" anchorY="middle">
        ENTER
      </Text>
      <pointLight position={[0, 1.65, 0.1]} color={portal.color} intensity={0.6} distance={4} />
    </group>
  );
}

function NavigationPortals({ playerRef, onActivePortalChange, navigate }) {
  const activeId = useRef(null);

  useFrame(() => {
    const player = playerRef.current?.position?.clone?.();
    let next = null;
    if (player) {
      let nearestDistance = 2.8;
      for (const portal of CAMPUS_PORTALS) {
        const [x, , z] = portal.position;
        const distance = Math.hypot(player.x - x, player.z - z);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          next = portal;
        }
      }
    }
    const nextId = next?.id || null;
    if (activeId.current !== nextId) {
      activeId.current = nextId;
      onActivePortalChange(nextId);
    }
  });

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.code !== 'KeyE' || !activeId.current) return;
      const portal = CAMPUS_PORTALS.find((item) => item.id === activeId.current);
      if (portal) navigate(portal.href);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  return (
    <group>
      {CAMPUS_PORTALS.map((portal) => (
        <CampusPortal key={portal.id} portal={portal} onSelect={(item) => navigate(item.href)} />
      ))}
    </group>
  );
}

function MobileDirectionControls() {
  const { setMovement, setIsJumping } = useMobileControls();
  const directions = [
    { label: 'Move forward', symbol: '↑', value: { x: 0, y: -1 }, className: 'forward' },
    { label: 'Move left', symbol: '←', value: { x: -1, y: 0 }, className: 'left' },
    { label: 'Move backward', symbol: '↓', value: { x: 0, y: 1 }, className: 'backward' },
    { label: 'Move right', symbol: '→', value: { x: 1, y: 0 }, className: 'right' },
  ];

  const pressDirection = (event, value) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setMovement(value);
  };
  const releaseDirection = (event) => {
    event.preventDefault();
    setMovement({ x: 0, y: 0 });
  };

  return (
    <div className="campus-world-touch-controls" aria-label="3D character movement">
      <div className="campus-world-dpad">
        {directions.map((direction) => (
          <button
            key={direction.className}
            type="button"
            className={`campus-world-dpad-button ${direction.className}`}
            aria-label={direction.label}
            onPointerDown={(event) => pressDirection(event, direction.value)}
            onPointerUp={releaseDirection}
            onPointerCancel={releaseDirection}
            onLostPointerCapture={releaseDirection}
          >
            {direction.symbol}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="campus-world-jump"
        onPointerDown={(event) => { event.preventDefault(); setIsJumping(true); }}
        onPointerUp={() => setIsJumping(false)}
        onPointerCancel={() => setIsJumping(false)}
        onLostPointerCapture={() => setIsJumping(false)}
      >
        JUMP
      </button>
    </div>
  );
}

export default function CampusWorld({ navigate, onActivePortalChange }) {
  const playerRef = useRef(null);

  return (
    <MobileControlsProvider>
      <CameraProvider>
        <SmoothedPositionProvider>
          <KeyboardControls map={KEY_MAP}>
            <Canvas
              shadows
              dpr={[1, 1.5]}
              camera={{ position: [0, 8, 12], fov: 55 }}
              gl={{ antialias: true, powerPreference: 'high-performance' }}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none' }}
            >
              <color attach="background" args={['#dce8e2']} />
              <fog attach="fog" args={['#dce8e2', 18, 48]} />
              <hemisphereLight args={['#f6f3e8', '#879b8d', 1.15]} />
              <directionalLight
                position={[8, 14, 6]}
                intensity={2.1}
                color="#fff4df"
                castShadow
                shadow-mapSize-width={1024}
                shadow-mapSize-height={1024}
                shadow-camera-left={-22}
                shadow-camera-right={22}
                shadow-camera-top={22}
                shadow-camera-bottom={-22}
              />
              <Physics gravity={[0, -9.81, 0]}>
                <CourtyardGround />
                <CharacterController ref={playerRef} spawnY={1.25} spawnX={0} spawnZ={0} />
                <IsometricCamera target={playerRef} />
                <NavigationPortals
                  playerRef={playerRef}
                  navigate={navigate}
                  onActivePortalChange={onActivePortalChange}
                />
              </Physics>
              <gridHelper args={[44, 44, '#a8b9ae', '#c6d2c9']} position={[0, 0.012, 0]} />
            </Canvas>
          </KeyboardControls>
          <MobileDirectionControls />
          <Leva collapsed />
        </SmoothedPositionProvider>
      </CameraProvider>
    </MobileControlsProvider>
  );
}
