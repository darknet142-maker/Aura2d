import React, { useState } from 'react';
import { Database, CheckCircle2, Plus, X } from 'lucide-react';
import {
  isSupabaseConfigured,
  SUPABASE_SQL_SETUP_SCRIPT,
} from '../../../services/musicService';
import type { EntityDatabase, AppNotification } from '../../../shared/types/domain.types';

export interface AdminDatabaseManagerProps {
  supabaseHealthMsg: string;
  entityDb: EntityDatabase;
  onRegisterEntity: (role: keyof EntityDatabase, rawName: string) => void;
  onDeleteEntity: (role: keyof EntityDatabase, nameToRemove: string) => void;
  onSaveAndSyncAll: (sectionLabel?: string) => void;
  pushNotification: (
    title: string,
    message: string,
    type?: AppNotification['type']
  ) => void;
}

export const AdminDatabaseManager: React.FC<AdminDatabaseManagerProps> = ({
  supabaseHealthMsg,
  entityDb,
  onRegisterEntity,
  onDeleteEntity,
  onSaveAndSyncAll,
  pushNotification,
}) => {
  const [showSqlEditorModal, setShowSqlEditorModal] = useState<boolean>(false);
  const [sqlCopiedBanner, setSqlCopiedBanner] = useState<boolean>(false);
  const [dbNewItemRole, setDbNewItemRole] =
    useState<keyof EntityDatabase>('artists');
  const [dbNewItemValue, setDbNewItemValue] = useState<string>('');

  return (
    <div className="flex-1 w-full bg-white border border-[#E2E5F1] rounded-2xl p-4 overflow-y-auto flex flex-col gap-4">
      <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-[#07080C] to-amber-500/10 border border-[#0D9488]/30 flex flex-col gap-3">
        {supabaseHealthMsg && (
          <div className="px-3 py-2 rounded-xl bg-[#EEF0F8]/50 border border-[#0D9488]/30 text-[11px] text-[#0F766E] font-medium">
            {supabaseHealthMsg}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E9FBF7] border border-[#0D9488]/30 flex items-center justify-center text-[#0D9488] shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-extrabold text-[#2E2A68]">
                  Architecture Supabase — Pistes Opus (-14 LUFS) &amp; Storage
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    isSupabaseConfigured()
                      ? 'bg-[#E9FBF7] text-[#0F766E] border border-[#0D9488]/30'
                      : 'bg-[#FEF6E4] text-[#B45309] border border-[#F59E0B]/40'
                  }`}
                >
                  {isSupabaseConfigured()
                    ? 'Cloud Supabase Connecté'
                    : 'Mode Hybride Local Actif'}
                </span>
              </div>
              <p className="text-[11px] text-[#3F445C]">
                4 Tables (`tracks`, `studio_entities`, `user_playlists`, `user_library_state`) + 2 Buckets (`audio_files` Opus &amp; `cover_files` Pochettes)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-[#E9FBF7] border border-[#0D9488]/30 text-[#0F766E] text-xs font-mono font-bold">
              Migrations CLI : supabase/migrations/0001_zero_trust_schema_and_rls.sql
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5F1] pb-3">
        <div>
          <h3 className="text-sm font-bold text-[#2E2A68] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#0D9488]" />
            <span>Base de Données Réutilisable (Listes Déroulantes)</span>
          </h3>
          <p className="text-xs text-[#3F445C]">
            Enregistrez les noms d'artistes, labels, beatmakers, ingénieurs et auteurs une seule fois pour les sélectionner partout.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onSaveAndSyncAll(
              'Base de Données Entités (Artistes, Labels, Équipe)'
            )
          }
          className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07080C] font-extrabold text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 transition cursor-pointer shrink-0"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Sauvegarder &amp; Synchroniser BDD</span>
        </button>
      </div>

      <div className="p-3.5 rounded-xl bg-[#F4F5FA] border border-[#0D9488]/30 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <select
          value={dbNewItemRole}
          onChange={(e) =>
            setDbNewItemRole(e.target.value as keyof EntityDatabase)
          }
          className="bg-white border border-[#D5DAEE] rounded-xl px-3 py-2 text-xs font-semibold text-[#08051B]"
        >
          <option value="artists">Artiste / Interprète</option>
          <option value="labels">Label Producteur</option>
          <option value="beatmakers">Beatmaker / Compositeur</option>
          <option value="engineers">Ingénieur du Son</option>
          <option value="lyricists">Auteur / Parolier</option>
        </select>
        <input
          type="text"
          value={dbNewItemValue}
          onChange={(e) => setDbNewItemValue(e.target.value)}
          placeholder="Saisir un ou plusieurs noms (séparés par une virgule)..."
          className="flex-1 bg-white border border-[#E2E5F1] rounded-xl px-3 py-2 text-xs text-[#08051B]"
        />
        <button
          type="button"
          onClick={() => {
            if (dbNewItemValue.trim()) {
              onRegisterEntity(dbNewItemRole, dbNewItemValue);
              setDbNewItemValue('');
            }
          }}
          className="px-4 py-2 rounded-xl bg-emerald-500 text-[#07080C] font-bold text-xs flex items-center justify-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Enregistrer dans la BDD</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {(
          [
            {
              key: 'artists',
              title: 'Artistes & Featurings',
              color: 'text-[#DE1B34]',
            },
            {
              key: 'labels',
              title: 'Labels Producteurs',
              color: 'text-amber-300',
            },
            {
              key: 'beatmakers',
              title: 'Beatmakers',
              color: 'text-emerald-400',
            },
            {
              key: 'engineers',
              title: 'Ingénieurs du Son',
              color: 'text-sky-300',
            },
            {
              key: 'lyricists',
              title: 'Auteurs & Paroliers',
              color: 'text-sky-300',
            },
          ] as const
        ).map((group) => (
          <div
            key={group.key}
            className="bg-[#F4F5FA] border border-[#E2E5F1] rounded-xl p-3 flex flex-col gap-2"
          >
            <div className="flex items-center justify-between border-b border-[#E2E5F1] pb-1.5">
              <span className={`text-xs font-bold ${group.color}`}>
                {group.title}
              </span>
              <span className="text-[10px] font-mono text-[#5E6582]">
                {entityDb[group.key].length} enregistré(s)
              </span>
            </div>
            <div className="max-h-48 overflow-y-auto flex flex-wrap gap-1.5 pt-1">
              {entityDb[group.key].map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E2E5F1] text-xs text-[#08051B]"
                >
                  <span className="truncate max-w-[150px]">{item}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteEntity(group.key, item)}
                    className="text-[#5E6582] hover:text-[#E0285A]"
                    title="Supprimer de la liste"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

