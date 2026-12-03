/**
 * Web Worker de génération des modèles 3D (exposé avec Comlink).
 * Reçoit un `ImageBitmap` (transféré) ou des pixels bruts, rend le tout sur un `OffscreenCanvas`
 * si besoin, puis renvoie la géométrie en transférant ses buffers.
 */
import { expose, transfer } from 'comlink';
import { buildModelGeometry, transferables, type ModelGeometry, type ModelMode, type ModelQuality, type RawImage } from './buildGeometry';

/** Côté maximal de l'image analysée : au-delà, aucun gain visible pour la grille. */
const MAX_INPUT = 320;

function pixelsOf(bitmap: ImageBitmap): RawImage {
  const scale = Math.min(1, MAX_INPUT / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2d context unavailable');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return ctx.getImageData(0, 0, width, height);
}

const api = {
  build(source: ImageBitmap | RawImage, mode: ModelMode, quality: ModelQuality): ModelGeometry | null {
    const img = 'data' in source ? source : pixelsOf(source);
    const geometry = buildModelGeometry(img, mode, quality);
    return geometry ? transfer(geometry, transferables(geometry)) : null;
  },
};

export type GeometryWorkerApi = typeof api;
expose(api);
