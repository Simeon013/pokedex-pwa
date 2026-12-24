/**
 * Réglages › Sauvegarde : exporter ses données dans un fichier, ou les restaurer depuis un
 * fichier (autre appareil, après avoir vidé le navigateur). La restauration remplace les
 * données présentes dans le fichier, après confirmation.
 */
import { useRef, useState } from 'react';
import { db } from '@/db/dexie';
import { BACKUP_STORES, BackupError, backupFileName, buildBackup, parseBackup, type BackupFile, type BackupStore, type BackupSummary } from '@/domain/backup';
import { formatNumber, useLang, useT } from '@/i18n';
import { useCollection } from '@/store/collection';
import { useQuiz } from '@/store/quiz';
import { useSettings } from '@/store/settings';
import { useTeams } from '@/store/teams';

const STORES: Record<BackupStore, { persist: { rehydrate: () => Promise<void> | void } }> = {
  collection: useCollection,
  teams: useTeams,
  quiz: useQuiz,
  settings: useSettings,
};

async function readRaw(name: string): Promise<string | null> {
  try {
    return (await db.kv.get(name))?.value ?? null;
  } catch {
    return localStorage.getItem(name);
  }
}

async function writeRaw(name: string, value: string): Promise<void> {
  try {
    await db.kv.put({ key: name, value });
  } catch {
    localStorage.setItem(name, value);
  }
}

export function BackupCard() {
  const t = useT();
  const lang = useLang();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ file: BackupFile; summary: BackupSummary } | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const exportData = async () => {
    const raw = Object.fromEntries(await Promise.all(BACKUP_STORES.map(async (n) => [n, await readRaw(n)] as const)));
    const now = new Date();
    const blob = new Blob([JSON.stringify(buildBackup(raw, now), null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = backupFileName(now);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMessage({ text: t('backup.exported', { file: a.download }) });
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setPending(null);
    try {
      setPending(parseBackup(await f.text()));
      setMessage(null);
    } catch (e) {
      setMessage({ text: t(e instanceof BackupError && e.reason === 'empty' ? 'backup.errorEmpty' : 'backup.errorFormat'), error: true });
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const restore = async () => {
    if (!pending) return;
    const names = Object.keys(pending.file.stores) as BackupStore[];
    for (const n of names) await writeRaw(n, JSON.stringify(pending.file.stores[n]));
    await Promise.all(names.map((n) => STORES[n].persist.rehydrate()));
    setPending(null);
    setMessage({ text: t('backup.restored') });
  };

  const s = pending?.summary;
  const n = (v: number) => formatNumber(v, lang);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{t('backup.intro')}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void exportData()} className="rounded-xl bg-accent px-4 py-2 text-sm font-bold text-accent-fg">
          {t('backup.export')}
        </button>
        <label className="cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-sm font-bold hover:bg-surface-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
          {t('backup.import')}
          <input ref={inputRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
        </label>
      </div>
      {s && (
        <div role="alertdialog" aria-labelledby="backup-confirm" className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-4">
          <p id="backup-confirm" className="font-bold">
            {t('backup.confirmTitle', { date: s.exportedAt.getTime() ? s.exportedAt.toLocaleString(lang, { dateStyle: 'long', timeStyle: 'short' }) : '?' })}
          </p>
          <ul className="mt-1.5 list-disc pl-5 text-sm">
            {pending.file.stores.collection && <li>{t('backup.sumCollection', { caught: n(s.caught), seen: n(s.seen), favorites: n(s.favorites), shiny: n(s.shinyFound) })}</li>}
            {pending.file.stores.teams && <li>{t('backup.sumTeams', { count: n(s.teams) })}</li>}
            {pending.file.stores.quiz && <li>{t('backup.sumQuiz', { days: n(s.dailyDays) })}</li>}
            {s.hasSettings && <li>{t('backup.sumSettings')}</li>}
          </ul>
          <p className="mt-2 text-sm">{t('backup.confirmWarning')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void restore()} className="rounded-xl bg-accent px-4 py-2 text-sm font-bold text-accent-fg">
              {t('backup.confirm')}
            </button>
            <button type="button" onClick={() => setPending(null)} className="rounded-xl border border-line bg-surface px-4 py-2 text-sm font-bold hover:bg-surface-2">
              {t('backup.cancel')}
            </button>
          </div>
        </div>
      )}
      <p role="status" className={`text-sm font-semibold ${message?.error ? 'text-red-700 dark:text-red-300' : ''}`}>
        {message?.text ?? ''}
      </p>
    </div>
  );
}
