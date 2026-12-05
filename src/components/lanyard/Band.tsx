"use client";

import * as THREE from "three";
import { useEffect, useMemo, useRef, useState } from "react";
import { extend, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import {
  BallCollider,
  CuboidCollider,
  RigidBody,
  useRopeJoint,
  useSphericalJoint,
  type RapierRigidBody,
} from "@react-three/rapier";
import {
  MeshLineGeometry,
  MeshLineMaterial,
  type MeshLineMaterialParameters,
} from "meshline";
import {
  loadCardBackImage,
  loadPortrait,
  makeTexture,
  paintCardAtlas,
  paintStrap,
} from "./textures";

extend({ MeshLineGeometry, MeshLineMaterial });

export const CARD_MODEL = "/assets/kartu.glb";
useGLTF.preload(CARD_MODEL);

type CardGLTF = {
  nodes: {
    card: THREE.Mesh;
    clip: THREE.Mesh;
    clamp: THREE.Mesh;
  };
  materials: {
    base: THREE.MeshStandardMaterial;
    metal: THREE.MeshStandardMaterial;
  };
};

/** Rope segments share these tuning values; damping keeps the swing tasteful. */
const segmentProps = {
  type: "dynamic" as const,
  canSleep: true,
  colliders: false as const,
  angularDamping: 4,
  linearDamping: 4,
};

export default function Band({
  photoUrl,
  onReady,
  maxSpeed = 50,
  minSpeed = 10,
}: {
  photoUrl: string;
  /** Fired once the badge is painted, compiled and on screen. */
  onReady?: () => void;
  maxSpeed?: number;
  minSpeed?: number;
}) {
  const band = useRef<THREE.Mesh>(null);
  const fixed = useRef<RapierRigidBody>(null!);
  const j1 = useRef<RapierRigidBody>(null!);
  const j2 = useRef<RapierRigidBody>(null!);
  const j3 = useRef<RapierRigidBody>(null!);
  const card = useRef<RapierRigidBody>(null!);

  const vec = useMemo(() => new THREE.Vector3(), []);
  const ang = useMemo(() => new THREE.Vector3(), []);
  const rot = useMemo(() => new THREE.Vector3(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);

  const { nodes, materials } = useGLTF(CARD_MODEL) as unknown as CardGLTF;
  const { width, height } = useThree((state) => state.size);

  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);

  // The card atlas is a 3072px canvas: painting and uploading it is the single
  // most expensive thing this component does, so it happens exactly once,
  // after the webfonts, the portrait and the card-back art are all in. Nothing
  // is drawn until then (the parent keeps the canvas faded out meanwhile).
  const [art, setArt] = useState<{
    card: ReturnType<typeof makeTexture>;
    strap: ReturnType<typeof makeTexture>;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      document.fonts?.ready ?? Promise.resolve(null),
      loadPortrait(photoUrl),
      loadCardBackImage(),
    ]).then(([, photo, cardBack]) => {
      if (cancelled) return;
      const card = makeTexture((canvas) => paintCardAtlas(canvas, photo, cardBack), false);
      const strap = makeTexture(paintStrap, true);
      strap.texture.wrapS = THREE.RepeatWrapping;
      strap.texture.wrapT = THREE.RepeatWrapping;
      setArt({ card, strap });
    });

    return () => {
      cancelled = true;
    };
  }, [photoUrl]);

  useEffect(() => {
    if (!art) return;
    return () => {
      art.card.texture.dispose();
      art.strap.texture.dispose();
    };
  }, [art]);

  // Once the meshes are in the scene, compile their shaders off the main
  // thread (KHR_parallel_shader_compile where available) and push the
  // textures to the GPU before the badge is revealed, so the first visible
  // frames don't stall on shader compilation or a big texture upload.
  useEffect(() => {
    if (!art) return;
    let cancelled = false;
    gl.initTexture(art.card.texture);
    gl.initTexture(art.strap.texture);
    gl.compileAsync(scene, camera)
      .catch(() => undefined)
      .then(() => {
        // Two frames: one to render with the compiled programs, one to present.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (!cancelled) onReady?.();
          }),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [art, gl, scene, camera, onReady]);

  const [curve] = useState(
    () =>
      new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(),
          new THREE.Vector3(),
          new THREE.Vector3(),
          new THREE.Vector3(),
        ],
        false,
        "chordal",
      ),
  );
  // MeshLineMaterial requires a resolution at construction time. The tuple is
  // memoised so R3F never tears the material down and rebuilds it; live size
  // changes go through the `resolution` prop instead.
  const materialArgs = useMemo<[MeshLineMaterialParameters]>(
    () => [{ resolution: new THREE.Vector2(1, 1) }],
    [],
  );

  const [dragged, drag] = useState<THREE.Vector3 | false>(false);
  const [hovered, hover] = useState(false);

  useRopeJoint(fixed, j1, [[0, 0, 0], [0, 0, 0], 0.5]);
  useRopeJoint(j1, j2, [[0, 0, 0], [0, 0, 0], 1]);
  useRopeJoint(j2, j3, [[0, 0, 0], [0, 0, 0], 1]);
  useSphericalJoint(j3, card, [[0, 0, 0], [0, 2, 0]]);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = dragged ? "grabbing" : "grab";
    return () => {
      document.body.style.cursor = "auto";
    };
  }, [hovered, dragged]);

  useFrame((state, delta) => {
    if (dragged) {
      vec.set(state.pointer.x, state.pointer.y, 0.5).unproject(state.camera);
      dir.copy(vec).sub(state.camera.position).normalize();
      vec.add(dir.multiplyScalar(state.camera.position.length()));
      for (const ref of [card, j1, j2, j3, fixed]) ref.current?.wakeUp();
      card.current?.setNextKinematicTranslation({
        x: vec.x - dragged.x,
        y: vec.y - dragged.y,
        z: vec.z - dragged.z,
      });
    }

    if (!fixed.current || !band.current) return;

    // Smooth the two middle joints so the strap reads as fabric, not a chain
    for (const ref of [j1, j2]) {
      const body = ref.current as RapierRigidBody & { lerped?: THREE.Vector3 };
      if (!body) continue;
      if (!body.lerped) body.lerped = new THREE.Vector3().copy(body.translation());
      const clamped = Math.max(
        0.1,
        Math.min(1, body.lerped.distanceTo(body.translation())),
      );
      body.lerped.lerp(
        body.translation(),
        delta * (minSpeed + clamped * (maxSpeed - minSpeed)),
      );
    }

    const l1 = (j1.current as RapierRigidBody & { lerped?: THREE.Vector3 }).lerped;
    const l2 = (j2.current as RapierRigidBody & { lerped?: THREE.Vector3 }).lerped;
    if (!l1 || !l2) return;

    curve.points[0].copy(j3.current.translation());
    curve.points[1].copy(l2);
    curve.points[2].copy(l1);
    curve.points[3].copy(fixed.current.translation());
    (band.current.geometry as MeshLineGeometry).setPoints(curve.getPoints(32));

    // Bleed off spin so the card settles facing the viewer
    ang.copy(card.current.angvel() as THREE.Vector3);
    rot.copy(card.current.rotation() as unknown as THREE.Vector3);
    card.current.setAngvel({ x: ang.x, y: ang.y - rot.y * 0.25, z: ang.z }, true);
  });

  return (
    <>
      {/* Bodies start fully extended and hanging straight down, i.e. already
          at rest, so the reveal lines up with the static poster in Lanyard. */}
      <group position={[0, 5, 0]}>
        <RigidBody ref={fixed} {...segmentProps} type="fixed" />
        <RigidBody position={[0, -0.5, 0]} ref={j1} {...segmentProps}>
          <BallCollider args={[0.1]} />
        </RigidBody>
        <RigidBody position={[0, -1.5, 0]} ref={j2} {...segmentProps}>
          <BallCollider args={[0.1]} />
        </RigidBody>
        <RigidBody position={[0, -2.5, 0]} ref={j3} {...segmentProps}>
          <BallCollider args={[0.1]} />
        </RigidBody>
        <RigidBody
          position={[0, -4.5, 0]}
          ref={card}
          {...segmentProps}
          type={dragged ? "kinematicPosition" : "dynamic"}
        >
          <CuboidCollider args={[0.8, 1.125, 0.01]} />
          <group
            scale={3.85}
            // y recalculated for the bigger scale: the card mesh's own top
            // edge sits at local y ~1.02, so this offset keeps the clip
            // aligned with the strap's actual joint anchor instead of
            // floating away from it as scale grows.
            position={[0, -2.83, -0.05]}
            data-cursor="grab"
            onPointerOver={() => hover(true)}
            onPointerOut={() => hover(false)}
            onPointerUp={(event: ThreeEvent<PointerEvent>) => {
              (event.target as Element)?.releasePointerCapture?.(event.pointerId);
              drag(false);
            }}
            onPointerDown={(event: ThreeEvent<PointerEvent>) => {
              (event.target as Element)?.setPointerCapture?.(event.pointerId);
              drag(
                new THREE.Vector3()
                  .copy(event.point)
                  .sub(vec.copy(card.current.translation())),
              );
            }}
          >
            {art ? (
              <>
                <mesh geometry={nodes.card.geometry}>
                  <meshPhysicalMaterial
                    // The card art is emissive, not lit: the scene's lights
                    // washed the photo out to a grey haze. This way the photo
                    // shows in its true colours and the thin clearcoat only
                    // adds a glint on top. If you change these, re-capture the
                    // poster layers (see Lanyard.tsx).
                    color="black"
                    emissive="white"
                    emissiveMap={art.card.texture}
                    emissiveMap-anisotropy={16}
                    specularIntensity={0.25}
                    clearcoat={0.1}
                    clearcoatRoughness={0.3}
                    roughness={0.6}
                    metalness={0}
                  />
                </mesh>
                <mesh geometry={nodes.clip.geometry} material={materials.metal} />
                <mesh geometry={nodes.clamp.geometry} material={materials.metal} />
              </>
            ) : null}
          </group>
        </RigidBody>
      </group>

      {art ? (
        <mesh ref={band}>
          <meshLineGeometry />
          <meshLineMaterial
            args={materialArgs}
            color="white"
            depthTest={false}
            resolution={[width, height]}
            useMap={1}
            map={art.strap.texture}
            repeat={[-3, 1]}
            lineWidth={1.7}
          />
        </mesh>
      ) : null}
    </>
  );
}
