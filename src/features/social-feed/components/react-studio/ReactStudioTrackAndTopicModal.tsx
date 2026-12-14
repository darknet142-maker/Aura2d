import React, { useMemo, useState } from 'react';
import { Check, MessageSquare, Music2, Pause, Play, Search, X } from 'lucide-react';
import { CoverArtwork } from '../../../../components/CoverArtwork';
import type { SocialTargetSubject } from '../../types/social-feed.types';
import type { TargetAudioLookupItem } from '../../hooks/useTargetDropAudioPreview';

export interface ReactStudioTrackAndTopicModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedTarget: SocialTargetSubject;
  availableTargets: SocialTargetSubject[];
  catalogueLookup?: TargetAudioLookupItem[];
  previewingKey?: string | null;
  onPreviewTargetDrop?: (target: SocialTargetSubject) => void;
  onSelectTarget: (target: SocialTargetSubject) => void;
}

function formatDurationMmSs(sec?: number): string {
  const safe = Math.max(0, Math.round(sec || 180));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * Panneau 3 de la D.A « React. » :
 * Sélection rapide d'un morceau (recherche instantanée, écoute Drop, bordure verte + coche)
 * OU création d'un Sujet libre pour réagir à une actu / débat sans morceau imposé.
 */
export const ReactStudioTrackAndTopicModal: React.FC<ReactStudioTrackAndTopicModalProps> = ({
  isOpen,
  onClose,
  selectedTarget,
  availableTargets,
  catalogueLookup = [],
  previewingKey,
  onPreviewTargetDrop,
  onSelectTarget,
}) => {
  const [tab, setTab] = useState<'TRACK' | 'TOPIC'>(
    selectedTarget.kind === 'TOPIC' ? 'TOPIC' : 'TRACK'
  );
  const [query, setQuery] = useState('');
  const [topicTitle, setTopicTitle] = useState(
    selectedTarget.kind === 'TOPIC' ? selectedTarget.title : ''
  );
  const [topicTag, setTopicTag] = useState(
    selectedTarget.kind === 'TOPIC' ? selectedTarget.genre || 'Débat' : 'Débat'
  );

  const trackTargets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = availableTargets.filter((t) => t.kind === 'TRACK');
    const pool = base.length > 0 ? base : availableTargets;
    if (!q) return pool;
    return pool.filter((t) =>
      `${t.title} ${t.entityName} ${t.genre}`.toLowerCase().includes(q)
    );
  }, [availableTargets, query]);

  if (!isOpen) return null;

  const handleApplyTopic = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = topicTitle.trim();
    if (!clean) return;
    onSelectTarget({
      kind: 'TOPIC',
      id: `topic-${Date.now().toString(36)}`,
      entityName: 'Sujet React.',
      title: clean.slice(0, 72),
      subtitle: topicTag.trim() || 'Sujet libre',
      genre: topicTag.trim() || 'Sujet libre',
      cover: '',
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sélectionner un morceau ou un sujet React"
      data-testid="react-studio-track-topic-modal"
      className="fixed inset-0 z-[180] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-md rounded-t-[26px] sm:rounded-[26px] bg-[#F2EEFF] border border-[#DBD2FA] overflow-hidden flex flex-col max-h-[86dvh] shadow-2xl">
        {/* En-tête */}
        <div className="px-4 pt-4 pb-3 border-b border-[#E6DFFF] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[#681BFF] text-white text-xs font-black flex items-center justify-center shrink-0">
              <Music2 className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-[#120A2E] truncate">
                Son ou sujet du React.
              </h2>
              <p className="text-[11px] text-[#3F445C] truncate">
                Choisis un titre DROP ou lance un débat libre
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le sélecteur"
            className="w-9 h-9 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Bascule Morceau / Sujet libre */}
        <div className="px-4 pt-3">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#F2EEFF] border border-[#E6DFFF]">
            <button
              type="button"
              data-testid="react-picker-tab-track"
              onClick={() => setTab('TRACK')}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                tab === 'TRACK'
                  ? 'bg-[#681BFF] text-white shadow-xs'
                  : 'text-[#4C22B8] hover:text-[#120A2E]'
              }`}
            >
              <Music2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Chanson DROP</span>
            </button>
            <button
              type="button"
              data-testid="react-picker-tab-topic"
              onClick={() => setTab('TOPIC')}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                tab === 'TOPIC'
                  ? 'bg-[#681BFF] text-white shadow-xs'
                  : 'text-[#4C22B8] hover:text-[#120A2E]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sujet libre</span>
            </button>
          </div>
        </div>

        {tab === 'TRACK' ? (
          <div className="p-4 flex-1 min-h-0 flex flex-col gap-3">
            {/* Barre de recherche identique à la planche */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#5E6582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un morceau..."
                aria-label="Rechercher un morceau"
                data-testid="react-track-search-input"
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] text-sm text-[#120A2E] placeholder-[#7A829E] focus:outline-none focus:border-[#22E545]"
              />
            </div>

            {/* Liste des morceaux avec sélection verte nette */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
              {trackTargets.length === 0 ? (
                <p className="text-center text-xs text-[#5E6582] py-8">
                  Aucun morceau trouvé pour « {query} ».
                </p>
              ) : (
                trackTargets.map((item) => {
                  const isSelected =
                    selectedTarget.kind === 'TRACK' &&
                    ((item.trackId && item.trackId === selectedTarget.trackId) ||
                      item.title === selectedTarget.title);
                  const lookup = catalogueLookup.find((c) => c.id === item.trackId);
                  const itemKey = `${item.kind}:${item.trackId || item.title}`;
                  const isPreviewing = previewingKey === itemKey;

                  return (
                    <div
                      key={itemKey}
                      data-testid={`react-track-option-${item.trackId || item.title}`}
                      className={`rounded-2xl p-2.5 border transition flex items-center gap-3 ${
                        isSelected
                          ? 'bg-[#F2EEFF] border-[#E5B857]'
                          : 'bg-[#F2EEFF] border-[#E6DFFF] hover:border-[#681BFF]/45'
                      }`}
                    >
                      {/* Bouton pré-écoute Drop */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreviewTargetDrop?.(item);
                        }}
                        aria-label={isPreviewing ? `Pause ${item.title}` : `Écouter le Drop de ${item.title}`}
                        className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-[#E6DFFF] group cursor-pointer"
                      >
                        <CoverArtwork
                          artworkType={item.artworkType}
                          coverUrl={item.cover || lookup?.cover}
                          title={item.title}
                          artist={item.entityName}
                        />
                        <span
                          className={`absolute inset-0 flex items-center justify-center transition ${
                            isPreviewing
                              ? 'bg-black/60 text-[#22E545]'
                              : 'bg-black/35 text-white opacity-90 group-hover:bg-black/55'
                          }`}
                        >
                          {isPreviewing ? (
                            <Pause className="w-4 h-4 fill-current" />
                          ) : (
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          )}
                        </span>
                      </button>

                      {/* Sélection du morceau */}
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTarget(item);
                          onClose();
                        }}
                        className="flex-1 min-w-0 text-left flex items-center justify-between gap-2 cursor-pointer py-1"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#3F445C] truncate">
                            {item.title}
                          </p>
                          <p className="text-xs text-[#3F445C] truncate">
                            {item.entityName} · {formatDurationMmSs(lookup?.dropDuration ? 210 : 185)}
                          </p>
                        </div>

                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition ${
                            isSelected
                              ? 'bg-[#E5B857] border-[#E5B857] text-[#080A0F]'
                              : 'border-[#CFC4F5] text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleApplyTopic} className="p-4 space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="react-topic-title-input"
                className="text-xs font-bold text-[#4C22B8]"
              >
                Quel est le sujet de ton React ?
              </label>
              <input
                id="react-topic-title-input"
                data-testid="react-topic-title-input"
                type="text"
                maxLength={72}
                value={topicTitle}
                onChange={(e) => setTopicTitle(e.target.value)}
                placeholder="Ex. Le meilleur couplet rap gabonais de 2026 ?"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-sm text-[#120A2E] placeholder-[#7A829E] focus:outline-none focus:border-[#22E545]"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#4C22B8]">Catégorie</span>
              <div className="flex flex-wrap gap-1.5">
                {['Débat', 'Actu Musique', 'Top 5', 'Décryptage', 'Anecdote Studio'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTopicTag(cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                      topicTag === cat
                        ? 'bg-[#22E545] border-[#22E545] text-[#051808]'
                        : 'bg-[#F2EEFF] border-[#E6DFFF] text-[#4C22B8] hover:text-[#120A2E]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              data-testid="react-topic-confirm-btn"
              disabled={!topicTitle.trim()}
              className="w-full min-h-[46px] rounded-full bg-white hover:bg-[#ECEFF5] disabled:opacity-45 text-[#080A0F] text-sm font-black transition cursor-pointer"
            >
              Valider ce sujet libre
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
