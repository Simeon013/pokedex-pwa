/**
 * Détection (une fois par session) de la capacité graphique de l'appareil.
 * - `none` : pas de WebGL → la 3D n'est pas proposée ;
 * - `low`  : rendu logiciel (SwiftShader, llvmpipe…), peu de mémoire ou peu de cœurs → qualité basse,
 *            pas d'anticrénelage ; la sonde de FPS (PerformanceMonitor) peut encore basculer en 2D ;
 * - `high` : GPU matériel correct.
 */
import type { ModelQuality } from './buildGeometry';

/**
 * Interrupteur global de la 3D. Désactivée : le rendu procédural depuis l'artwork n'est pas
 * jugé assez beau. Le code reste en place pour une future source de vrais modèles 3D.
 */
export const FEATURE_3D = false;

export type GpuTier = 'none' | 'low' | 'high';

let cached: GpuTier | null = null;
/** Mis à vrai quand la sonde de performance a jugé l'appareil trop lent : plus de 3D cette session. */
let declined = false;

export function detectGpuTier(): GpuTier {
  if (cached) return cached;
  cached = probe();
  return cached;
}

function probe(): GpuTier {
  if (typeof document === 'undefined') return 'none';
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return 'none';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) return 'low';
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    if ((memory !== undefined && memory < 4) || (navigator.hardwareConcurrency || 8) <= 2) return 'low';
    return 'high';
  } catch {
    return 'none';
  }
}

export function is3dAvailable(): boolean {
  return FEATURE_3D && !declined && detectGpuTier() !== 'none';
}

export function decline3d() {
  declined = true;
}

/** Qualité effective : un appareil modeste reste en qualité basse quel que soit le réglage. */
export function effectiveQuality(setting: ModelQuality): ModelQuality {
  return detectGpuTier() === 'low' ? 'low' : setting;
}

/** Pour les tests. */
export function resetCapabilities(tier: GpuTier | null = null) {
  cached = tier;
  declined = false;
}
