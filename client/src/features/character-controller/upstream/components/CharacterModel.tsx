import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';

export const FEMALE_AVATAR_URL =
  'https://models.codelove.in/library/animated-characters-retro/human-female-a.glb';

function ProceduralAvatar({ locomotionType = 'idle' }) {
  const root = useRef(null);
  useFrame(({ clock }) => {
    if (!root.current) return;
    const moving = locomotionType === 'walk' || locomotionType === 'run';
    root.current.position.y = moving
      ? Math.abs(Math.sin(clock.elapsedTime * 8)) * 0.075
      : Math.sin(clock.elapsedTime * 1.4) * 0.025;
  });
  return (
    <group ref={root}>
      <mesh castShadow position={[0, 1.95, 0]}>
        <capsuleGeometry args={[0.28, 0.76, 5, 12]} />
        <meshStandardMaterial color="#f2e7d9" roughness={0.88} />
      </mesh>
      <mesh castShadow position={[0, 1.2, 0]}>
        <coneGeometry args={[0.55, 0.86, 10]} />
        <meshStandardMaterial color="#2a7773" roughness={0.82} />
      </mesh>
      <mesh castShadow position={[0, 2.82, 0]}>
        <sphereGeometry args={[0.32, 16, 14]} />
        <meshStandardMaterial color="#c98969" roughness={0.9} />
      </mesh>
      <mesh castShadow position={[0, 3.02, -0.04]} scale={[1.08, 1.08, 1.02]}>
        <sphereGeometry args={[0.32, 16, 12]} />
        <meshStandardMaterial color="#513b32" roughness={1} />
      </mesh>
      <mesh castShadow position={[0, 2.62, -0.17]}>
        <capsuleGeometry args={[0.11, 0.66, 4, 8]} />
        <meshStandardMaterial color="#513b32" roughness={1} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh castShadow position={[side * 0.38, 1.95, 0]}>
            <capsuleGeometry args={[0.075, 0.53, 4, 8]} />
            <meshStandardMaterial color="#c98969" roughness={0.9} />
          </mesh>
          <mesh castShadow position={[side * 0.14, 0.43, 0]}>
            <capsuleGeometry args={[0.085, 0.75, 4, 8]} />
            <meshStandardMaterial color="#3f4751" roughness={0.9} />
          </mesh>
          <mesh castShadow position={[side * 0.14, 0.08, 0.08]} scale={[1, 0.52, 1.6]}>
            <sphereGeometry args={[0.12, 12, 8]} />
            <meshStandardMaterial color="#403b37" roughness={0.8} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 2.83, 0.285]}>
        <sphereGeometry args={[0.035, 8, 8]} />
        <meshStandardMaterial color="#322621" />
      </mesh>
    </group>
  );
}

function LoadedAvatar({ locomotionType = 'idle', animationSpeed = 1 }) {
  const group = useRef(null);
  const { scene, animations } = useGLTF(FEMALE_AVATAR_URL);
  const { actions } = useAnimations(animations, group);
  const activeAction = useRef(null);

  useEffect(() => {
    const actionNames = Object.keys(actions || {});
    const pattern = locomotionType === 'run'
      ? /run|sprint/i
      : locomotionType === 'walk'
        ? /walk|walking/i
        : /idle|stand/i;
    const actionName = actionNames.find((name) => pattern.test(name));

    if (!actionName || !actions[actionName]) {
      activeAction.current = null;
      return undefined;
    }

    const action = actions[actionName];
    action.reset().fadeIn(0.18).play();
    action.timeScale = animationSpeed;
    activeAction.current = action;
    return () => {
      action.fadeOut(0.16);
      activeAction.current = null;
    };
  }, [actions, locomotionType, animationSpeed]);

  useFrame(({ clock }) => {
    if (!group.current || activeAction.current) return;
    const moving = locomotionType === 'walk' || locomotionType === 'run';
    group.current.position.y = moving
      ? Math.abs(Math.sin(clock.elapsedTime * 8)) * 0.035
      : Math.sin(clock.elapsedTime * 1.4) * 0.012;
  });

  return (
    <group ref={group}>
      <primitive object={scene} />
    </group>
  );
}

class AvatarLoadBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? <ProceduralAvatar locomotionType={this.props.locomotionType} />
      : this.props.children;
  }
}

export function CharacterFallback({ locomotionType = 'idle' }) {
  return <ProceduralAvatar locomotionType={locomotionType} />;
}

export function CharacterModel(props) {
  return (
    <AvatarLoadBoundary locomotionType={props.locomotionType}>
      <LoadedAvatar {...props} />
    </AvatarLoadBoundary>
  );
}

useGLTF.preload(FEMALE_AVATAR_URL);
