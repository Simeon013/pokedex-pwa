import { describe, expect, it } from 'vitest';
import { buildModelGeometry, distanceTransform, downsample, transferables, type RawImage } from './buildGeometry';

/** Disque rouge opaque de rayon r au centre d'une image transparente. */
function disc(size: number, r: number): RawImage {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) <= r) data.set([220, 30, 40, 255], (y * size + x) * 4);
    }
  }
  return { width: size, height: size, data };
}

describe('downsample', () => {
  it('recadre sur la partie opaque et ajoute une marge transparente', () => {
    const g = downsample(disc(200, 40), 50)!;
    expect(Math.max(g.w, g.h)).toBeLessThanOrEqual(52);
    expect(g.alpha[0]).toBe(0);
    const c = Math.floor(g.h / 2) * g.w + Math.floor(g.w / 2);
    expect(g.alpha[c]).toBeCloseTo(1);
    expect(g.rgb[c * 3]).toBeCloseTo(Math.pow((220 / 255 + 0.055) / 1.055, 2.4), 2);
  });

  it('image transparente : null', () => {
    expect(downsample({ width: 4, height: 4, data: new Uint8ClampedArray(64) }, 10)).toBeNull();
    expect(buildModelGeometry({ width: 4, height: 4, data: new Uint8ClampedArray(64) }, 'relief', 'low')).toBeNull();
  });
});

describe('distanceTransform', () => {
  it('croît vers le centre d’un carré', () => {
    const w = 9;
    const inside = new Uint8Array(w * w);
    for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) inside[y * w + x] = 1;
    const d = distanceTransform(inside, w, w);
    expect(d[0]).toBe(0);
    expect(d[1 * w + 1]).toBe(1);
    expect(d[4 * w + 4]).toBe(4);
  });
});

describe('relief', () => {
  const g = buildModelGeometry(disc(256, 100), 'relief', 'low')!;

  it('produit un maillage fermé (chaque arête partagée par exactement deux triangles)', () => {
    const idx = g.index!;
    const n = g.positions.length / 3;
    const edges = new Map<number, number>();
    for (let t = 0; t < idx.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const a = idx[t + k]!;
        const b = idx[t + ((k + 1) % 3)]!;
        const key = a < b ? a * n + b : b * n + a;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    expect([...edges.values()].every((c) => c === 2)).toBe(true);
  });

  it('est centré, de taille 2 et bombé au centre', () => {
    expect(g.bounds[0]).toBeCloseTo(2, 1);
    expect(g.bounds[1]).toBeCloseTo(2, 1);
    expect(g.bounds[2]).toBeGreaterThan(0.5);
    let best = -1;
    let bestD = Infinity;
    for (let v = 0; v < g.positions.length / 3; v++) {
      const d = Math.hypot(g.positions[v * 3]!, g.positions[v * 3 + 1]!) - g.positions[v * 3 + 2]!;
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    // Sommet central de la face avant : le plus haut, normale tournée vers la caméra.
    expect(g.positions[best * 3 + 2]).toBeCloseTo(g.bounds[2] / 2, 1);
    expect(g.normals[best * 3 + 2]).toBeGreaterThan(0.95);
  });

  it('reprend les couleurs de l’image (dos légèrement assombri)', () => {
    expect(g.colors[0]).toBeCloseTo(0.716, 1);
    const back = g.positions.length / 2;
    expect(g.colors[back]).toBeLessThan(g.colors[0]!);
  });

  it('expose des buffers transférables', () => {
    expect(transferables(g)).toHaveLength(4);
  });

  it('la qualité augmente le nombre de sommets', () => {
    const hi = buildModelGeometry(disc(256, 100), 'relief', 'high')!;
    expect(hi.positions.length).toBeGreaterThan(g.positions.length * 3);
  });
});

describe('voxels', () => {
  it('un cube par pixel opaque, plus épais au centre', () => {
    const g = buildModelGeometry(disc(256, 100), 'voxel', 'low')!;
    expect(g.index).toBeNull();
    const area = Math.PI * 12 * 12;
    expect(g.instanceCount).toBeGreaterThan(area * 0.8);
    expect(g.instanceCount).toBeLessThan(area * 1.3);
    const depths = [];
    for (let i = 0; i < g.instanceCount; i++) depths.push(g.instances![i * 6 + 5]!);
    expect(Math.max(...depths)).toBeGreaterThan(Math.min(...depths) * 2);
    expect(g.instanceColors![0]).toBeCloseTo(0.716, 1);
  });
});
