import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { apiClient } from '../lib/env';

interface AppVersionInfo {
  available: boolean;
  app: string;
  latest_version?: string;
  apk_url?: string;
  release_notes?: string;
  force_update?: boolean;
}

const CURRENT_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined) || '1.0.0';
const DISMISS_KEY = 'decuise_partner_dismissed_update';

function isNewerVersion(latest: string, current: string): boolean {
  const toNums = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const a = toNums(latest);
  const b = toNums(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff > 0) return true;
    if (diff < 0) return false;
  }
  return false;
}

export const AppUpdateChecker: React.FC = () => {
  const [update, setUpdate] = useState<AppVersionInfo | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    apiClient
      .get<AppVersionInfo>('/api/v1/app-version?app=partner')
      .then((res) => {
        if (!active || !res.data?.available || !res.data.latest_version || !res.data.apk_url) return;
        const latest = res.data.latest_version;
        if (!isNewerVersion(latest, CURRENT_VERSION)) return;
        try {
          if (!res.data.force_update && localStorage.getItem(DISMISS_KEY) === latest) return;
        } catch {
          // ignore storage errors
        }
        setUpdate(res.data);
      })
      .catch(() => {
        // Never block app startup if update check fails
      });
    return () => {
      active = false;
    };
  }, []);

  if (!update || !update.apk_url) return null;

  const dismiss = () => {
    try {
      if (update.latest_version) localStorage.setItem(DISMISS_KEY, update.latest_version);
    } catch {
      // ignore storage errors
    }
    setUpdate(null);
  };

  return (
    <div className="fixed inset-0 z-[2000] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-surface border border-brand-light rounded-3xl p-6 shadow-2xl flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-2xl bg-brand-orange/15 text-brand-orange inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">system_update</span>
          </span>
          <div>
            <h2 className="font-headline text-lg font-bold text-brand-dark">Update Available</h2>
            <p className="text-xs text-muted-text mt-0.5">
              A new version (<strong className="text-brand-dark">v{update.latest_version}</strong>) of decuIse Partner is ready.
            </p>
          </div>
        </div>

        {update.release_notes && (
          <div className="max-h-32 overflow-y-auto rounded-xl bg-surface-subtle border border-brand-light p-3 text-xs text-brand-dark/90 whitespace-pre-line">
            {update.release_notes.replace(/\[force-update\]/gi, '').trim()}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          {!update.force_update && (
            <button
              type="button"
              onClick={dismiss}
              className="px-4 py-2.5 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark"
            >
              Later
            </button>
          )}
          <a
            href={update.apk_url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-5 py-2.5 rounded-full bg-brand-orange text-white font-label text-xs font-bold shadow-sm hover:opacity-95 inline-flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>Download &amp; Install</span>
          </a>
        </div>
      </div>
    </div>
  );
};
