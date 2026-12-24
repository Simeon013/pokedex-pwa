/**
 * Sauvegarde des données de l'utilisateur dans un fichier JSON : collection, équipes, quiz
 * (records, défis du jour) et réglages. Le fichier reprend tel quel ce que chaque store
 * enregistre (`{ state, version }`), pour être relu sans conversion.
 */

export const BACKUP_STORES = ['collection', 'teams', 'quiz', 'settings'] as const;
export type BackupStore = (typeof BACKUP_STORES)[number];

export interface PersistedStore {
  state: Record<string, unknown>;
  version: number;
}

export interface BackupFile {
  app: 'pokedex-pwa';
  format: 1;
  exportedAt: string;
  stores: Partial<Record<BackupStore, PersistedStore>>;
}

export interface BackupSummary {
  exportedAt: Date;
  caught: number;
  seen: number;
  favorites: number;
  shinyFound: number;
  teams: number;
  dailyDays: number;
  hasSettings: boolean;
}

export class BackupError extends Error {
  constructor(public readonly reason: 'json' | 'format' | 'empty') {
    super(reason);
  }
}

/** Contenu brut de chaque store (chaîne JSON lue dans le stockage, ou null). */
export function buildBackup(raw: Partial<Record<BackupStore, string | null>>, now: Date): BackupFile {
  const stores: BackupFile['stores'] = {};
  for (const name of BACKUP_STORES) {
    const text = raw[name];
    if (!text) continue;
    try {
      const parsed = JSON.parse(text) as unknown;
      if (isPersisted(parsed)) stores[name] = parsed;
    } catch {
      // Store illisible : ignoré.
    }
  }
  return { app: 'pokedex-pwa', format: 1, exportedAt: now.toISOString(), stores };
}

function isPersisted(v: unknown): v is PersistedStore {
  return typeof v === 'object' && v !== null && typeof (v as PersistedStore).state === 'object' && (v as PersistedStore).state !== null && !Array.isArray((v as PersistedStore).state) && typeof (v as PersistedStore).version === 'number';
}

const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);

/** Lit et vérifie un fichier de sauvegarde ; lève BackupError si ce n'en est pas un. */
export function parseBackup(text: string): { file: BackupFile; summary: BackupSummary } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('json');
  }
  const d = data as Partial<BackupFile>;
  if (typeof d !== 'object' || d === null || d.app !== 'pokedex-pwa' || d.format !== 1 || typeof d.stores !== 'object' || d.stores === null) throw new BackupError('format');
  const stores: BackupFile['stores'] = {};
  for (const name of BACKUP_STORES) {
    const s = (d.stores as Record<string, unknown>)[name];
    if (s === undefined) continue;
    if (!isPersisted(s)) throw new BackupError('format');
    stores[name] = s;
  }
  if (Object.keys(stores).length === 0) throw new BackupError('empty');
  const exportedAt = new Date(typeof d.exportedAt === 'string' ? d.exportedAt : NaN);
  const c = stores.collection?.state ?? {};
  const summary: BackupSummary = {
    exportedAt: Number.isNaN(exportedAt.getTime()) ? new Date(0) : exportedAt,
    caught: len(c.caught),
    seen: len(c.seen),
    favorites: len(c.favorites),
    shinyFound: len(c.shinyFound),
    teams: len(stores.teams?.state.teams),
    dailyDays: Object.keys((stores.quiz?.state.daily as object | undefined) ?? {}).length,
    hasSettings: Boolean(stores.settings),
  };
  return { file: { app: 'pokedex-pwa', format: 1, exportedAt: summary.exportedAt.toISOString(), stores }, summary };
}

export function backupFileName(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `pokedex-sauvegarde-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}
