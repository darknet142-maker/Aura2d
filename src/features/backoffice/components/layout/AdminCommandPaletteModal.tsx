import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, X, ArrowRight, Disc3, Users, ShieldAlert, LayoutDashboard,
} from 'lucide-react';
import { ADMIN_SPACES_REGISTRY, type AdminSpaceId } from '../../types/admin-spaces.types';
import type { AdminInboxCountsState } from '../../hooks/useAdminInboxCounts';
import type { Track, AppUser } from '../../../../shared/types/domain.types';

export interface AdminCommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  inbox: AdminInboxCountsState;
  users: AppUser[];
  tracks: Track[];
  onNavigateToSpace: (spaceId: AdminSpaceId) => void;
  onSelectUser: (userId: string) => void;
  onSelectTrack: (trackId: string) => void;
}

interface PaletteResultItem {
  id: string;
  group: 'ESPACES' | 'UTILISATEURS' | 'TITRES';
  title: string;
  subtitle: string;
  badgeCount?: number;
  urgent?: boolean;
  onSelect: () => void;
}

export const AdminCommandPaletteModal: React.FC<AdminCommandPaletteModalProps> = ({
  isOpen,
  onClose,
  inbox,
  users,
  tracks,
  onNavigateToSpace,
  onSelectUser,
  onSelectTrack,
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIdx(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const items = useMemo<PaletteResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    const out: PaletteResultItem[] = [];

    for (const space of ADMIN_SPACES_REGISTRY) {
      const count = inbox.bySpace[space.id] || 0;
      const matches =
        !q ||
        space.name.toLowerCase().includes(q) ||
        space.code.toLowerCase().includes(q) ||
        space.subtitle.toLowerCase().includes(q) ||
        (q.includes('signal') && space.id === '01_MODERATION') ||
        (q.includes('mod') && space.id === '01_MODERATION') ||
        (q.includes('badge') && space.id === '03_LISTENERS');
      if (matches) {
        out.push({
          id: `space:${space.id}`,
          group: 'ESPACES',
          title: space.name,
          subtitle: inbox.tooltipsBySpace[space.id] || space.subtitle,
          badgeCount: count > 0 ? count : undefined,
          urgent: space.badgeTone === 'URGENT',
          onSelect: () => {
            onNavigateToSpace(space.id);
            onClose();
          },
        });
      }
    }

    if (q.length >= 1) {
      const matchedUsers = users
        .filter(
          (u) =>
            u.name.toLowerCase().includes(q) ||
            (u.email || '').toLowerCase().includes(q) ||
            u.id.toLowerCase().includes(q)
        )
        .slice(0, 6);

      for (const u of matchedUsers) {
        out.push({
          id: `user:${u.id}`,
          group: 'UTILISATEURS',
          title: u.name,
          subtitle: `${u.email || u.id} · ${u.role} · ${u.plan || 'FREE'}`,
          onSelect: () => {
            onSelectUser(u.id);
            onClose();
          },
        });
      }

      const matchedTracks = tracks
        .filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.id.toLowerCase().includes(q)
        )
        .slice(0, 6);

      for (const t of matchedTracks) {
        out.push({
          id: `track:${t.id}`,
          group: 'TITRES',
          title: t.title,
          subtitle: `${t.artist} · ${t.category} · ${t.realPlays || 0} écoutes`,
          onSelect: () => {
            onSelectTrack(t.id);
            onClose();
          },
        });
      }
    }

    return out;
  }, [query, inbox, users, tracks, onNavigateToSpace, onSelectUser, onSelectTrack, onClose]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((prev) => (items.length === 0 ? 0 : Math.min(prev + 1, items.length - 1)));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Enter' && items[activeIdx]) {
        e.preventDefault();
        items[activeIdx].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, items, activeIdx, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label="Recherche globale Administration DROP"
    >
      <button
        type="button"
        aria-label="Fermer la recherche globale"
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-sm cursor-default"
      />
      <div className="relative z-10 w-full max-w-xl bg-white border border-[#E2E5F1] rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#E2E5F1]">
          <Search size={16} className="text-[#D4AF37] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Aller vers un espace, chercher un utilisateur, un titre ou un signalement..."
            className="flex-1 bg-transparent text-sm text-[#08051B] placeholder-[#64748B] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la recherche globale"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5E6582] hover:text-[#08051B] hover:bg-[#E4E7F4] transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B]">
              Aucun résultat pour « {query} ».
            </div>
          ) : (
            items.map((item, idx) => {
              const selected = idx === activeIdx;
              const Icon =
                item.group === 'UTILISATEURS'
                  ? Users
                  : item.group === 'TITRES'
                    ? Disc3
                    : item.urgent
                      ? ShieldAlert
                      : LayoutDashboard;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={item.onSelect}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                    selected
                      ? 'bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#08051B]'
                      : 'border border-transparent text-[#2E2A68] hover:bg-[#E4E7F4]'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-[#EEF0F8] border border-[#E2E5F1] flex items-center justify-center shrink-0 text-[#5E6582]">
                    <Icon size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] font-bold truncate">{item.title}</span>
                      <span className="text-[9px] font-bold uppercase tracking-wider text-[#64748B]">
                        {item.group}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#3F445C] truncate">{item.subtitle}</p>
                  </div>
                  {item.badgeCount && item.badgeCount > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                        item.urgent
                          ? 'bg-rose-500 text-white'
                          : 'bg-amber-500 text-[#080A0F]'
                      }`}
                    >
                      {item.badgeCount}
                    </span>
                  )}
                  <ArrowRight size={13} className="text-[#64748B] shrink-0" />
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[#E2E5F1] bg-[#F4F5FA] flex items-center justify-between text-[10px] text-[#64748B]">
          <span>↑↓ Naviguer · Entrée Ouvrir · Échap Fermer</span>
          <span className="font-bold text-[#5E6582]">
            {inbox.totalPending > 0
              ? `${inbox.totalPending} élément(s) en attente`
              : 'Inbox à zéro'}
          </span>
        </div>
      </div>
    </div>
  );
};
