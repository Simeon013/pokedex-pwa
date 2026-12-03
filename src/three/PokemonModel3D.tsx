/**
 * Scène 3D d'un Pokémon (chargée à la demande avec React.lazy : Three.js n'est jamais dans le
 * bundle principal).
 *
 * - Géométrie générée dans un Web Worker puis mise en cache (voir `loadModel.ts`).
 * - OrbitControls amortis (rotation, zoom borné, pas de panoramique), rotation automatique lente
 *   sauf en mouvement réduit, bouton de recentrage.
 * - Éclairage doux : hémisphère + lumière principale + contre-jour teinté par le type.
 * - Ombre de contact au sol, fond dégradé aux couleurs du type (CSS, derrière un canvas transparent).
 * - PerformanceMonitor : sous MIN_FPS en moyenne, `onFallback('slow')` est appelé (repli 2D).
 */
import { ContactShadows, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, MathUtils, Matrix4, MeshStandardMaterial } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { ModelGeometry, ModelMode, ModelQuality } from './buildGeometry';
import { detectGpuTier } from './capabilities';
import { loadModelGeometry } from './loadModel';

/** Seuil de repli 2D (images par seconde, moyenne glissante). */
const MIN_FPS = 24;

export interface PokemonModel3DProps {
  id: number;
  url: string;
  shiny: boolean;
  mode: ModelMode;
  quality: ModelQuality;
  reduced: boolean;
  /** Couleurs du type (fond et contre-jour). */
  colors: [string, string];
  label: string;
  labels: { loading: string; reset: string; hint: string };
  onFallback: (reason: 'slow' | 'error') => void;
}

function ReliefMesh({ g, shiny }: { g: ModelGeometry; shiny: boolean }) {
  const geometry = useMemo(() => {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(g.positions, 3));
    geo.setAttribute('normal', new BufferAttribute(g.normals, 3));
    geo.setAttribute('color', new BufferAttribute(g.colors, 3));
    if (g.index) geo.setIndex(new BufferAttribute(g.index, 1));
    geo.computeBoundingSphere();
    return geo;
  }, [g]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow>
      <meshStandardMaterial vertexColors roughness={shiny ? 0.32 : 0.62} metalness={shiny ? 0.28 : 0.04} envMapIntensity={0} />
    </mesh>
  );
}

function VoxelMesh({ g, shiny }: { g: ModelGeometry; shiny: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const box = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const material = useMemo(() => new MeshStandardMaterial({ roughness: shiny ? 0.35 : 0.7, metalness: shiny ? 0.25 : 0.02 }), [shiny]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || !g.instances || !g.instanceColors) return;
    const m = new Matrix4();
    const c = new Color();
    for (let i = 0; i < g.instanceCount; i++) {
      const o = i * 6;
      // Légère réduction : de fines rainures soulignent chaque bloc.
      m.makeScale((g.instances[o + 3] ?? 0) * 0.94, (g.instances[o + 4] ?? 0) * 0.94, g.instances[o + 5] ?? 0);
      m.setPosition(g.instances[o] ?? 0, g.instances[o + 1] ?? 0, g.instances[o + 2] ?? 0);
      mesh.setMatrixAt(i, m);
      c.setRGB(g.instanceColors[i * 3] ?? 0, g.instanceColors[i * 3 + 1] ?? 0, g.instanceColors[i * 3 + 2] ?? 0);
      mesh.setColorAt(i, c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [g]);
  useEffect(() => () => {
    box.dispose();
    material.dispose();
  }, [box, material]);
  return <instancedMesh ref={ref} args={[box, material, g.instanceCount]} castShadow />;
}

/** Apparition : le modèle grandit et pivote légèrement à son arrivée. */
function Entrance({ children, reduced, modelKey }: { children: React.ReactNode; reduced: boolean; modelKey: string }) {
  const ref = useRef<Group>(null);
  const t = useRef(0);
  useEffect(() => {
    t.current = reduced ? 1 : 0;
  }, [modelKey, reduced]);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g || t.current >= 1) return;
    t.current = Math.min(1, t.current + dt * 1.6);
    const e = 1 - Math.pow(1 - t.current, 3);
    g.scale.setScalar(MathUtils.lerp(0.55, 1, e));
    g.rotation.y = MathUtils.lerp(-0.9, 0, e);
  });
  return <group ref={ref}>{children}</group>;
}

export default function PokemonModel3D(props: PokemonModel3DProps) {
  const { id, url, shiny, mode, quality, reduced, colors, label, labels, onFallback } = props;
  const tier = detectGpuTier();
  const [state, setState] = useState<{ key: string; g: ModelGeometry } | null>(null);
  const controls = useRef<OrbitControlsImpl>(null);
  const key = `${id}|${shiny}|${mode}|${quality}|${url}`;
  const fallback = useRef(onFallback);
  fallback.current = onFallback;

  useEffect(() => {
    let alive = true;
    loadModelGeometry({ id, shiny, mode, quality, url })
      .then((g) => {
        if (!alive) return;
        if (g) setState({ key, g });
        else fallback.current('error');
      })
      .catch(() => alive && fallback.current('error'));
    return () => {
      alive = false;
    };
  }, [key]);

  const g = state?.g;
  const loading = state?.key !== key;
  const floorY = g ? -g.bounds[1] / 2 - 0.02 : -1;

  return (
    <div
      role="img"
      aria-label={label}
      data-no-swipe
      data-model-3d={loading ? 'loading' : 'ready'}
      className="relative size-full touch-none overflow-hidden rounded-[2rem]"
      style={{ background: `radial-gradient(circle at 50% 38%, color-mix(in oklab, ${colors[0]} 42%, transparent), transparent 62%), linear-gradient(160deg, color-mix(in oklab, ${colors[0]} 22%, transparent), color-mix(in oklab, ${colors[1]} 26%, transparent))` }}
    >
      <Canvas
        dpr={tier === 'low' ? 1 : [1, 2]}
        gl={{ antialias: tier !== 'low', alpha: true, powerPreference: 'high-performance' }}
        camera={{ position: [0, 0.15, 3.4], fov: 40, near: 0.1, far: 50 }}
        frameloop="always"
        aria-hidden
      >
        {/* Moyenne sur ~2,5 s : sous 24 images/s, on repasse en 2D. */}
        <PerformanceMonitor bounds={() => [MIN_FPS, 1000]} onDecline={() => fallback.current('slow')} />
        <hemisphereLight args={['#ffffff', '#3a3550', 0.9]} />
        <directionalLight position={[2.5, 3.5, 4]} intensity={1.7} />
        <directionalLight position={[-3, 1.5, -3]} intensity={1.4} color={colors[0]} />
        <ambientLight intensity={0.25} />
        {g && (
          <Entrance reduced={reduced} modelKey={state.key}>
            {g.mode === 'voxel' ? <VoxelMesh g={g} shiny={shiny} /> : <ReliefMesh g={g} shiny={shiny} />}
          </Entrance>
        )}
        <ContactShadows position={[0, floorY, 0]} opacity={0.5} blur={2.6} scale={4} far={2.2} resolution={tier === 'low' ? 256 : 512} frames={reduced ? 1 : Infinity} />
        <OrbitControls
          ref={controls}
          makeDefault
          enableDamping
          dampingFactor={0.08}
          enablePan={false}
          minDistance={1.8}
          maxDistance={6.5}
          minPolarAngle={0.25}
          maxPolarAngle={Math.PI - 0.25}
          autoRotate={!reduced}
          autoRotateSpeed={1.1}
        />
      </Canvas>

      {loading && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-3 text-sm font-semibold text-fg">
            <span className="size-10 animate-spin rounded-full border-4 border-fg/20 border-t-fg motion-reduce:animate-none" aria-hidden />
            <span role="status">{labels.loading}</span>
          </div>
        </div>
      )}
      <p className="pointer-events-none absolute inset-x-0 bottom-2 px-6 text-center text-[11px] leading-tight font-medium text-balance text-muted">{labels.hint}</p>
      <button
        type="button"
        onClick={() => controls.current?.reset()}
        className="absolute top-2 right-2 rounded-lg border border-line bg-surface/80 px-2 py-1 text-xs font-semibold text-fg backdrop-blur hover:bg-surface-2"
      >
        {labels.reset}
      </button>
    </div>
  );
}
