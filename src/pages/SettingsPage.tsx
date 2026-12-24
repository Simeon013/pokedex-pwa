/**
 * Réglages : apparence (thème, langue, animations), son, sauvegarde des données, données hors ligne (espace, protection,
 * vidage du cache), installation de l'application, mentions.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { resetMemoryCache } from '@/db/cache';
import { clearDataCache, requestPersistentStorage, storageEstimate } from '@/db/dexie';
import { LANGS, type Lang } from '@/domain/models';
import { LANG_LABELS, useLang, useT } from '@/i18n';
import { useInstall } from '@/pwa/install';
import { useSettings, type MotionPref, type ThemePref } from '@/store/settings';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { BackupCard } from '@/components/BackupCard';

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <h2 className="text-lg font-extrabold">{title}</h2>
      <div className="mt-4 space-y-5">{children}</div>
    </section>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-1 rounded-2xl border border-line bg-surface p-1">
        {options.map((o) => (
          <label key={o.value} className={`flex-1 cursor-pointer rounded-xl px-3 py-2 text-center text-sm font-semibold whitespace-nowrap transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${value === o.value ? 'bg-surface-2 text-fg shadow-sm' : 'text-muted hover:text-fg'}`}>
            <input type="radio" className="sr-only" name={label} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span className="text-sm font-semibold">{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-fg/15 transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
    </label>
  );
}

const formatBytes = (n: number, lang: Lang) => {
  const units = ['o', 'Ko', 'Mo', 'Go'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${new Intl.NumberFormat(lang, { maximumFractionDigits: i ? 1 : 0 }).format(n)} ${lang === 'fr' ? units[i] : (['B', 'KB', 'MB', 'GB'][i] ?? '')}`;
};

export default function SettingsPage() {
  const t = useT();
  useDocumentTitle(t('settings.title'));
  const lang = useLang();
  const s = useSettings();
  const install = useInstall();
  const [usage, setUsage] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [persisted, setPersisted] = useState(false);

  const refreshUsage = () => void storageEstimate().then((e) => setUsage(e ? e.usage : null));
  useEffect(() => {
    refreshUsage();
    void navigator.storage?.persisted?.().then(setPersisted);
  }, []);

  const clearCache = async () => {
    await clearDataCache();
    resetMemoryCache();
    if ('caches' in window) await Promise.all(['pokeapi-media', 'pokeapi-data', 'images-optimized'].map((c) => caches.delete(c)));
    setMessage(t('settings.cacheCleared'));
    refreshUsage();
  };
  const persist = async () => {
    const ok = await requestPersistentStorage();
    setPersisted(ok);
    setMessage(t(ok ? 'settings.persistOn' : 'settings.persistOff'));
  };

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6 pb-16 sm:px-6">
      <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{t('settings.title')}</h1>
      <div className="mt-6 space-y-5">
        <Card title={t('settings.appearance')}>
          <Choice<ThemePref>
            label={t('settings.theme')}
            value={s.theme}
            onChange={s.setTheme}
            options={[
              { value: 'system', label: t('settings.themeSystem') },
              { value: 'light', label: t('settings.themeLight') },
              { value: 'dark', label: t('settings.themeDark') },
            ]}
          />
          <label className="block">
            <span className="mb-2 block text-sm font-semibold">{t('settings.language')}</span>
            <select value={s.lang} onChange={(e) => s.setLang(e.target.value as Lang)} className="w-full rounded-2xl border border-line bg-surface px-4 py-3 font-semibold">
              {LANGS.map((l) => (
                <option key={l} value={l} className="bg-bg text-fg">
                  {LANG_LABELS[l]}
                </option>
              ))}
            </select>
          </label>
          <Choice<MotionPref>
            label={t('settings.motion')}
            value={s.motion}
            onChange={s.setMotion}
            options={[
              { value: 'system', label: t('settings.motionSystem') },
              { value: 'reduced', label: t('settings.motionReduced') },
              { value: 'full', label: t('settings.motionFull') },
            ]}
          />
          <Toggle label={t('settings.shinyDefault')} checked={s.shiny} onChange={() => s.toggleShiny()} />
        </Card>

        <Card title={t('settings.sound')}>
          <Toggle label={t('settings.playCry')} checked={s.playCryOnOpen} onChange={s.setPlayCryOnOpen} />
        </Card>

        <Card title={t('backup.title')}>
          <BackupCard />
        </Card>

        <Card title={t('settings.data')}>
          <p className="text-sm">{usage === null ? t('settings.storageUnknown') : t('settings.storage', { used: formatBytes(usage, lang) })}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void clearCache()} className="rounded-xl border border-line bg-surface px-4 py-2 text-sm font-bold hover:bg-surface-2">
              {t('settings.clearCache')}
            </button>
            <button type="button" onClick={() => void persist()} disabled={persisted} className="rounded-xl border border-line bg-surface px-4 py-2 text-sm font-bold hover:bg-surface-2 disabled:opacity-60">
              {persisted ? `✓ ${t('settings.persistOn')}` : t('settings.persist')}
            </button>
          </div>
          <p className="text-xs text-muted">{t('settings.clearCacheHint')}</p>
          {message && (
            <p role="status" className="text-sm font-semibold">
              {message}
            </p>
          )}
        </Card>

        <Card title={t('settings.install')}>
          <p className="text-sm text-muted">{t('settings.installHint')}</p>
          {install.installed ? (
            <p className="text-sm font-semibold">✓ {t('settings.installed')}</p>
          ) : install.event ? (
            <button type="button" onClick={() => void install.install()} className="rounded-xl bg-accent px-4 py-2 text-sm font-bold text-accent-fg">
              {t('settings.install')}
            </button>
          ) : (
            <p className="text-sm">{t('settings.installUnavailable')}</p>
          )}
        </Card>

        <Card title={t('settings.about')}>
          <p className="text-sm text-muted">{t('settings.aboutText')}</p>
        </Card>
      </div>
    </div>
  );
}
