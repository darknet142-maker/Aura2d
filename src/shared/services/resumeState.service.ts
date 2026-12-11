export const DROP_RESUME_STATE_KEY = 'drop_resume_state_v1';
export const DROP_SAVE_RESUME_EVENT = 'drop:save-resume-before-update';

const RESUME_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type ResumeModalId =
  | 'NONE'
  | 'PLAYLIST'
  | 'EQ'
  | 'QUEUE'
  | 'OPTIONS'
  | 'MINI'
  | 'RECOMMEND';

export type ResumeHubTabId =
  | 'EXPLORER'
  | 'OVIO'
  | 'RANGS'
  | 'AWARDS'
  | 'RECOS'
  | 'ARTISTES'
  | 'PROFIL'
  | 'MISSIONS';

export type ResumeProfileTabId = 'BIBLIOTHEQUE' | 'PROFIL_AVATAR' | 'COMPTE';
export type ResumeLibraryFilterId = 'FAVORIS' | 'PLAYLISTS' | 'ARTISTES';

export interface DropResumeSnapshot {
  trackId?: string;
  albumId?: string;
  currentTimeSec?: number;
  isDropMode?: boolean;
  wasPlaying?: boolean;
  activeModal?: ResumeModalId;
  hubTab?: ResumeHubTabId;
  profileTab?: ResumeProfileTabId;
  profileLibraryFilter?: ResumeLibraryFilterId;
  partnerTabs?: Record<string, string>;
  updatedAtIso: string;
}

export function loadResumeState(): DropResumeSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DROP_RESUME_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DropResumeSnapshot> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.updatedAtIso === 'string') {
      const ageMs = Date.now() - Date.parse(parsed.updatedAtIso);
      if (Number.isFinite(ageMs) && ageMs > RESUME_MAX_AGE_MS) {
        return null;
      }
    }
    return {
      ...parsed,
      updatedAtIso:
        typeof parsed.updatedAtIso === 'string'
          ? parsed.updatedAtIso
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function patchResumeState(
  partial: Partial<Omit<DropResumeSnapshot, 'updatedAtIso'>>
): DropResumeSnapshot {
  const existing = loadResumeState();
  const next: DropResumeSnapshot = {
    ...(existing ?? {}),
    ...partial,
    ...(partial.partnerTabs
      ? {
          partnerTabs: {
            ...(existing?.partnerTabs ?? {}),
            ...partial.partnerTabs,
          },
        }
      : {}),
    updatedAtIso: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DROP_RESUME_STATE_KEY, JSON.stringify(next));
    } catch {
      // Ignore private browsing or storage quota limits
    }
  }
  return next;
}

export function clearResumeState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DROP_RESUME_STATE_KEY);
    window.sessionStorage.removeItem('drop_admin_nav_resume_v1');
  } catch {
    // Ignore storage errors
  }
}

export function requestImmediateResumeFlush(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(DROP_SAVE_RESUME_EVENT));
  } catch {
    // Ignore dispatch errors
  }
}
