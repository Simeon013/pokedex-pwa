/**
 * Chargement d'un modèle 3D : cache IndexedDB (table `geometry`) → sinon téléchargement de
 * l'artwork, génération dans le Web Worker, puis mise en cache. Les requêtes identiques en cours
 * sont partagées. Sans Worker/OffscreenCanvas, la génération se fait sur le fil principal.
 */
import { transfer, wrap, type Remote } from 'comlink';
import { db, type GeometryRecord } from '@/db/dexie';
import { buildModelGeometry, type ModelGeometry, type ModelMode, type ModelQuality } from './buildGeometry';
import type { GeometryWorkerApi } from './geometry.worker';

/** À incrémenter si l'algorithme change : les anciens modèles en cache sont ignorés. */
export const GEOMETRY_VERSION = 2;

export const modelKey = (id: number, shiny: boolean, mode: ModelMode, quality: ModelQuality) =>
  `v${GEOMETRY_VERSION}|${id}|${shiny ? 'shiny' : 'normal'}|${mode}|${quality}`;

let worker: Remote<GeometryWorkerApi> | null = null;
function getWorker(): Remote<GeometryWorkerApi> | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return null;
  worker = wrap<GeometryWorkerApi>(new Worker(new URL('./geometry.worker.ts', import.meta.url), { type: 'module' }));
  return worker;
}

function toRecord(key: string, g: ModelGeometry): GeometryRecord {
  const buf = (a: ArrayBufferView | null) => (a ? (a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength) as ArrayBuffer) : null);
  return {
    key,
    mode: g.mode,
    positions: buf(g.positions)!,
    normals: buf(g.normals)!,
    colors: buf(g.colors)!,
    index: buf(g.index),
    instances: buf(g.instances),
    instanceColors: buf(g.instanceColors),
    instanceCount: g.instanceCount,
    bounds: g.bounds,
    createdAt: Date.now(),
  };
}

function fromRecord(r: GeometryRecord): ModelGeometry {
  return {
    mode: r.mode ?? (r.instances ? 'voxel' : 'relief'),
    positions: new Float32Array(r.positions),
    normals: new Float32Array(r.normals),
    colors: new Float32Array(r.colors),
    index: r.index ? new Uint32Array(r.index) : null,
    instances: r.instances ? new Float32Array(r.instances) : null,
    instanceColors: r.instanceColors ? new Float32Array(r.instanceColors) : null,
    instanceCount: r.instanceCount,
    bounds: r.bounds,
  };
}

async function generate(url: string, mode: ModelMode, quality: ModelQuality, signal?: AbortSignal): Promise<ModelGeometry | null> {
  const res = await fetch(url, { signal, mode: 'cors' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bitmap = await createImageBitmap(await res.blob());
  const w = getWorker();
  if (w) return w.build(transfer(bitmap, [bitmap]), mode, quality);
  // Repli sans worker : lecture des pixels sur le fil principal.
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2d context unavailable');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return buildModelGeometry(ctx.getImageData(0, 0, canvas.width, canvas.height), mode, quality);
}

const inflight = new Map<string, Promise<ModelGeometry | null>>();

export function loadModelGeometry(
  opts: { id: number; shiny: boolean; mode: ModelMode; quality: ModelQuality; url: string },
  signal?: AbortSignal,
): Promise<ModelGeometry | null> {
  const key = modelKey(opts.id, opts.shiny, opts.mode, opts.quality);
  const pending = inflight.get(key);
  if (pending) return pending;
  const job = (async () => {
    try {
      const hit = await db.geometry.get(key).catch(() => undefined);
      if (hit) return fromRecord(hit);
    } catch {
      /* cache indisponible : on génère */
    }
    const g = await generate(opts.url, opts.mode, opts.quality, signal);
    if (g) void db.geometry.put(toRecord(key, g)).catch(() => undefined);
    return g;
  })().finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}
