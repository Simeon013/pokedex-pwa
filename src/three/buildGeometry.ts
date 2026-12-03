/**
 * Génération procédurale d'un modèle 3D à partir d'un artwork 2D (fonction pure, sans DOM :
 * elle tourne dans un Web Worker et se teste telle quelle).
 *
 * Principe (« gonflage » de silhouette) :
 * 1. L'image est recadrée sur sa partie opaque puis réduite à une grille (résolution selon la qualité).
 * 2. Masque alpha → transformée de distance (chanfrein 3-4) : chaque pixel connaît sa distance au bord.
 * 3. Mode « relief » : la profondeur suit sqrt(distance) — bord fin, centre bombé, comme un ballon.
 *    La face avant est une grille triangulée façon marching squares (coins à 3 sommets coupés en
 *    diagonale, donc contour moins crénelé), la face arrière en est le miroir, et des parois relient
 *    les deux le long du contour. Lissage laplacien des hauteurs et du contour, normales lissées.
 * 4. Mode « voxels » : un cube par pixel opaque, d'autant plus épais qu'il est loin du bord
 *    (rendu en `InstancedMesh`, un seul appel de dessin).
 *
 * Toutes les sorties sont des tableaux typés transférables (aucune copie entre worker et page).
 */

export type ModelMode = 'relief' | 'voxel';
export type ModelQuality = 'low' | 'medium' | 'high';

export interface RawImage {
  width: number;
  height: number;
  /** RGBA 8 bits, non prémultiplié (format de `ImageData`). */
  data: Uint8ClampedArray;
}

export interface ModelGeometry {
  mode: ModelMode;
  /** Relief : sommets (xyz), normales (xyz), couleurs (rgb 0–1), indices des triangles. */
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  index: Uint32Array | null;
  /** Voxels : par instance x, y, z, largeur, hauteur, profondeur ; couleurs rgb. */
  instances: Float32Array | null;
  instanceColors: Float32Array | null;
  instanceCount: number;
  /** Dimensions de la boîte englobante (largeur, hauteur, profondeur). Le modèle est centré. */
  bounds: [number, number, number];
}

/** Côté le plus long de la grille selon le mode et la qualité. */
export const RESOLUTION: Record<ModelMode, Record<ModelQuality, number>> = {
  relief: { low: 64, medium: 100, high: 148 },
  voxel: { low: 26, medium: 38, high: 54 },
};

/** Taille du modèle (côté le plus long) et épaisseur maximale de chaque face, en unités de scène. */
const SIZE = 2;
const MAX_BULGE = 0.34;
const MIN_THICKNESS = 0.025;
const ALPHA_CUT = 0.5;

/** Les couleurs de sommet sont lues en espace linéaire par Three.js : conversion depuis sRGB. */
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

interface Grid {
  w: number;
  h: number;
  /** Opacité 0–1 par pixel. */
  alpha: Float32Array;
  /** Couleur rgb 0–1 par pixel (non prémultipliée, espace linéaire). */
  rgb: Float32Array;
}

/** Recadre sur les pixels opaques et réduit par moyenne de zone (couleurs pondérées par l'alpha). */
export function downsample(img: RawImage, maxSide: number): Grid | null {
  const { width, height, data } = img;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const scale = Math.min(1, maxSide / Math.max(cw, ch));
  // Une marge d'un pixel de chaque côté garantit un contour fermé.
  const w = Math.max(1, Math.round(cw * scale)) + 2;
  const h = Math.max(1, Math.round(ch * scale)) + 2;
  const alpha = new Float32Array(w * h);
  const rgb = new Float32Array(w * h * 3);
  const sx = cw / (w - 2);
  const sy = ch / (h - 2);
  for (let gy = 1; gy < h - 1; gy++) {
    const ya = y0 + (gy - 1) * sy;
    const yb = Math.min(y0 + gy * sy, y1 + 1);
    for (let gx = 1; gx < w - 1; gx++) {
      const xa = x0 + (gx - 1) * sx;
      const xb = Math.min(x0 + gx * sx, x1 + 1);
      let a = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = Math.floor(ya); y < Math.ceil(yb); y++) {
        for (let x = Math.floor(xa); x < Math.ceil(xb); x++) {
          const o = (y * width + x) * 4;
          const pa = (data[o + 3] ?? 0) / 255;
          a += pa;
          r += (data[o] ?? 0) * pa;
          g += (data[o + 1] ?? 0) * pa;
          b += (data[o + 2] ?? 0) * pa;
          n++;
        }
      }
      const i = gy * w + gx;
      alpha[i] = n ? a / n : 0;
      if (a > 0) {
        rgb[i * 3] = toLinear(r / a / 255);
        rgb[i * 3 + 1] = toLinear(g / a / 255);
        rgb[i * 3 + 2] = toLinear(b / a / 255);
      }
    }
  }
  return { w, h, alpha, rgb };
}

/** Distance (en pixels, chanfrein 3-4) de chaque pixel intérieur au pixel extérieur le plus proche. */
export function distanceTransform(inside: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e9;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = inside[i] ? INF : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : (d[y * w + x] ?? 0));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i] ?? INF, at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i] ?? INF, at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
    }
  }
  for (let i = 0; i < d.length; i++) d[i] = (d[i] ?? 0) / 3;
  return d;
}

function computeNormals(pos: Float32Array, index: Uint32Array): Float32Array {
  const n = new Float32Array(pos.length);
  for (let t = 0; t < index.length; t += 3) {
    const a = (index[t] ?? 0) * 3;
    const b = (index[t + 1] ?? 0) * 3;
    const c = (index[t + 2] ?? 0) * 3;
    const ux = (pos[b] ?? 0) - (pos[a] ?? 0);
    const uy = (pos[b + 1] ?? 0) - (pos[a + 1] ?? 0);
    const uz = (pos[b + 2] ?? 0) - (pos[a + 2] ?? 0);
    const vx = (pos[c] ?? 0) - (pos[a] ?? 0);
    const vy = (pos[c + 1] ?? 0) - (pos[a + 1] ?? 0);
    const vz = (pos[c + 2] ?? 0) - (pos[a + 2] ?? 0);
    // Produit vectoriel non normalisé : pondération par l'aire.
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (const o of [a, b, c]) {
      n[o] = (n[o] ?? 0) + nx;
      n[o + 1] = (n[o + 1] ?? 0) + ny;
      n[o + 2] = (n[o + 2] ?? 0) + nz;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i] ?? 0, n[i + 1] ?? 0, n[i + 2] ?? 0) || 1;
    n[i] = (n[i] ?? 0) / l;
    n[i + 1] = (n[i + 1] ?? 0) / l;
    n[i + 2] = (n[i + 2] ?? 0) / l;
  }
  return n;
}

function buildRelief(grid: Grid): ModelGeometry | null {
  const { w, h, alpha, rgb } = grid;
  const inside = new Uint8Array(w * h);
  for (let i = 0; i < inside.length; i++) inside[i] = (alpha[i] ?? 0) >= ALPHA_CUT ? 1 : 0;
  const dist = distanceTransform(inside, w, h);
  let maxD = 0;
  for (const v of dist) if (v > maxD) maxD = v;
  if (maxD === 0) return null;

  // Grille des coins : valeurs moyennes des (au plus) 4 pixels voisins.
  const cw = w + 1;
  const chh = h + 1;
  const cAlpha = new Float32Array(cw * chh);
  const cHeight = new Float32Array(cw * chh);
  const cColor = new Float32Array(cw * chh * 3);
  for (let cy = 0; cy < chh; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      let a = 0;
      let d = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      let wsum = 0;
      for (const [px, py] of [
        [cx - 1, cy - 1],
        [cx, cy - 1],
        [cx - 1, cy],
        [cx, cy],
      ] as const) {
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const i = py * w + px;
        const pa = alpha[i] ?? 0;
        a += pa;
        d += dist[i] ?? 0;
        r += (rgb[i * 3] ?? 0) * pa;
        g += (rgb[i * 3 + 1] ?? 0) * pa;
        b += (rgb[i * 3 + 2] ?? 0) * pa;
        wsum += pa;
      }
      const ci = cy * cw + cx;
      cAlpha[ci] = a / 4;
      cHeight[ci] = d / 4;
      if (wsum > 0) {
        cColor[ci * 3] = r / wsum;
        cColor[ci * 3 + 1] = g / wsum;
        cColor[ci * 3 + 2] = b / wsum;
      }
    }
  }
  const cInside = new Uint8Array(cw * chh);
  for (let i = 0; i < cInside.length; i++) cInside[i] = (cAlpha[i] ?? 0) >= ALPHA_CUT ? 1 : 0;

  // Lissage laplacien des hauteurs (restreint à l'intérieur) : supprime les arêtes du chanfrein.
  for (let it = 0; it < 3; it++) {
    const next = cHeight.slice();
    for (let cy = 1; cy < chh - 1; cy++) {
      for (let cx = 1; cx < cw - 1; cx++) {
        const i = cy * cw + cx;
        if (!cInside[i]) continue;
        next[i] = ((cHeight[i] ?? 0) * 2 + (cHeight[i - 1] ?? 0) + (cHeight[i + 1] ?? 0) + (cHeight[i - cw] ?? 0) + (cHeight[i + cw] ?? 0)) / 6;
      }
    }
    cHeight.set(next);
  }

  // Triangulation de la face avant (sens trigonométrique vu depuis +z, y vers le haut).
  const vertexOf = new Int32Array(cw * chh).fill(-1);
  let vCount = 0;
  const tris: number[] = [];
  const use = (ci: number) => {
    if (vertexOf[ci] === -1) vertexOf[ci] = vCount++;
    return vertexOf[ci] ?? 0;
  };
  for (let cy = 0; cy < chh - 1; cy++) {
    for (let cx = 0; cx < cw - 1; cx++) {
      const tl = cy * cw + cx;
      const tr = tl + 1;
      const bl = tl + cw;
      const br = bl + 1;
      // Ordre cyclique trigonométrique (l'axe y de l'image est inversé dans la scène).
      const ring = [bl, br, tr, tl].filter((c) => cInside[c]);
      if (ring.length === 4) {
        const [a, b, c, d] = ring.map(use) as [number, number, number, number];
        tris.push(a, b, c, a, c, d);
      } else if (ring.length === 3) {
        const [a, b, c] = ring.map(use) as [number, number, number];
        tris.push(a, b, c);
      }
    }
  }
  if (!tris.length) return null;

  const scale = SIZE / Math.max(w, h);
  const bulge = MAX_BULGE;
  const xy = new Float32Array(vCount * 2);
  const zf = new Float32Array(vCount);
  const col = new Float32Array(vCount * 3);
  for (let ci = 0; ci < vertexOf.length; ci++) {
    const v = vertexOf[ci] ?? -1;
    if (v < 0) continue;
    const cx = ci % cw;
    const cy = Math.floor(ci / cw);
    xy[v * 2] = (cx - w / 2) * scale;
    xy[v * 2 + 1] = (h / 2 - cy) * scale;
    zf[v] = MIN_THICKNESS + bulge * Math.sqrt(Math.max(0, cHeight[ci] ?? 0) / maxD);
    col[v * 3] = cColor[ci * 3] ?? 0;
    col[v * 3 + 1] = cColor[ci * 3 + 1] ?? 0;
    col[v * 3 + 2] = cColor[ci * 3 + 2] ?? 0;
  }

  // Arêtes du contour : utilisées par un seul triangle de la face avant.
  const edgeCount = new Map<number, number>();
  const key = (a: number, b: number) => (a < b ? a * vCount + b : b * vCount + a);
  for (let t = 0; t < tris.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = tris[t + k] ?? 0;
      const b = tris[t + ((k + 1) % 3)] ?? 0;
      const kk = key(a, b);
      edgeCount.set(kk, (edgeCount.get(kk) ?? 0) + 1);
    }
  }
  const boundary: Array<[number, number]> = [];
  for (let t = 0; t < tris.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = tris[t + k] ?? 0;
      const b = tris[t + ((k + 1) % 3)] ?? 0;
      if (edgeCount.get(key(a, b)) === 1) boundary.push([a, b]);
    }
  }

  // Lissage du contour : chaque sommet du bord se rapproche de la moyenne de ses voisins de bord.
  const nbrs = new Map<number, number[]>();
  for (const [a, b] of boundary) {
    (nbrs.get(a) ?? nbrs.set(a, []).get(a)!).push(b);
    (nbrs.get(b) ?? nbrs.set(b, []).get(b)!).push(a);
  }
  for (let it = 0; it < 2; it++) {
    const snapshot = xy.slice();
    for (const [v, list] of nbrs) {
      if (list.length !== 2) continue;
      const [p, q] = list as [number, number];
      xy[v * 2] = (snapshot[v * 2] ?? 0) * 0.5 + ((snapshot[p * 2] ?? 0) + (snapshot[q * 2] ?? 0)) * 0.25;
      xy[v * 2 + 1] = (snapshot[v * 2 + 1] ?? 0) * 0.5 + ((snapshot[p * 2 + 1] ?? 0) + (snapshot[q * 2 + 1] ?? 0)) * 0.25;
    }
  }

  // Assemblage : face avant [0, n), face arrière [n, 2n) en miroir, parois du contour.
  const total = vCount * 2;
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  for (let v = 0; v < vCount; v++) {
    for (const [o, sign] of [
      [v, 1],
      [v + vCount, -1],
    ] as const) {
      positions[o * 3] = xy[v * 2] ?? 0;
      positions[o * 3 + 1] = xy[v * 2 + 1] ?? 0;
      positions[o * 3 + 2] = (zf[v] ?? 0) * sign;
      // Le dos est légèrement assombri : on devine qu'il est « inventé ».
      const k = sign > 0 ? 1 : 0.82;
      colors[o * 3] = (col[v * 3] ?? 0) * k;
      colors[o * 3 + 1] = (col[v * 3 + 1] ?? 0) * k;
      colors[o * 3 + 2] = (col[v * 3 + 2] ?? 0) * k;
    }
  }
  const index = new Uint32Array(tris.length * 2 + boundary.length * 6);
  let p = 0;
  for (let t = 0; t < tris.length; t += 3) {
    index[p++] = tris[t] ?? 0;
    index[p++] = tris[t + 1] ?? 0;
    index[p++] = tris[t + 2] ?? 0;
  }
  for (let t = 0; t < tris.length; t += 3) {
    index[p++] = (tris[t] ?? 0) + vCount;
    index[p++] = (tris[t + 2] ?? 0) + vCount;
    index[p++] = (tris[t + 1] ?? 0) + vCount;
  }
  for (const [u, v] of boundary) {
    const bu = u + vCount;
    const bv = v + vCount;
    index[p++] = u;
    index[p++] = bu;
    index[p++] = bv;
    index[p++] = u;
    index[p++] = bv;
    index[p++] = v;
  }

  let maxZ = 0;
  for (const z of zf) if (z > maxZ) maxZ = z;
  return {
    mode: 'relief',
    positions,
    normals: computeNormals(positions, index),
    colors,
    index,
    instances: null,
    instanceColors: null,
    instanceCount: 0,
    bounds: [w * scale, h * scale, maxZ * 2],
  };
}

function buildVoxels(grid: Grid): ModelGeometry | null {
  const { w, h, alpha, rgb } = grid;
  const inside = new Uint8Array(w * h);
  let count = 0;
  for (let i = 0; i < inside.length; i++) {
    inside[i] = (alpha[i] ?? 0) >= ALPHA_CUT ? 1 : 0;
    count += inside[i] ?? 0;
  }
  if (!count) return null;
  const dist = distanceTransform(inside, w, h);
  let maxD = 0;
  for (const v of dist) if (v > maxD) maxD = v;
  const scale = SIZE / Math.max(w, h);
  const instances = new Float32Array(count * 6);
  const instanceColors = new Float32Array(count * 3);
  let n = 0;
  let maxDepth = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!inside[i]) continue;
      // Épaisseur par paliers entiers de voxels : aspect « blocs » assumé.
      const layers = 1 + 2 * Math.round(Math.sqrt((dist[i] ?? 0) / (maxD || 1)) * 3);
      const depth = layers * scale;
      if (depth > maxDepth) maxDepth = depth;
      instances.set([(x + 0.5 - w / 2) * scale, (h / 2 - y - 0.5) * scale, 0, scale, scale, depth], n * 6);
      instanceColors.set([rgb[i * 3] ?? 0, rgb[i * 3 + 1] ?? 0, rgb[i * 3 + 2] ?? 0], n * 3);
      n++;
    }
  }
  return {
    mode: 'voxel',
    positions: new Float32Array(0),
    normals: new Float32Array(0),
    colors: new Float32Array(0),
    index: null,
    instances,
    instanceColors,
    instanceCount: count,
    bounds: [w * scale, h * scale, maxDepth],
  };
}

/** Construit le modèle ; `null` si l'image est entièrement transparente. */
export function buildModelGeometry(img: RawImage, mode: ModelMode, quality: ModelQuality): ModelGeometry | null {
  const grid = downsample(img, RESOLUTION[mode][quality]);
  if (!grid) return null;
  return mode === 'voxel' ? buildVoxels(grid) : buildRelief(grid);
}

/** Liste des buffers d'un modèle, pour les transférer sans copie (postMessage). */
export function transferables(g: ModelGeometry): ArrayBuffer[] {
  return [g.positions, g.normals, g.colors, g.index, g.instances, g.instanceColors]
    .filter((a): a is NonNullable<typeof a> => !!a && a.byteLength > 0)
    .map((a) => a.buffer as ArrayBuffer);
}
