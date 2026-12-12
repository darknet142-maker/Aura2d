import React, { useMemo, useState } from 'react';
import { Mic, Send, Video, X } from 'lucide-react';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import type {
  ComposerSelectableOption,
  PostArchetype,
  SocialTargetKind,
  SocialTargetSubject,
  StudioAudioCaptureMode,
} from '../types/social-feed.types';
import { StudioSearchableTargetDropdown } from './StudioSearchableTargetDropdown';
import type { TargetAudioLookupItem } from '../hooks/useTargetDropAudioPreview';

export type { ComposerSelectableOption };

export interface PublishRecoAndStatusModalProps {
  isOpen: boolean;
  defaultTrackTarget: SocialTargetSubject;
  trackOptions: ComposerSelectableOption[];
  albumOptions: ComposerSelectableOption[];
  artistOptions: ComposerSelectableOption[];
  activeCount?: number;
  maxCount?: number;
  onClose: () => void;
  onPublishCard: (archetype: PostArchetype, target: SocialTargetSubject, caption: string) => boolean | void;
  onOpenCameraStudio: (mode: StudioAudioCaptureMode, target: SocialTargetSubject) => void;
  catalogueLookup?: TargetAudioLookupItem[];
}

export const PublishRecoAndStatusModal: React.FC<PublishRecoAndStatusModalProps> = ({
  isOpen,
  defaultTrackTarget,
  trackOptions,
  albumOptions,
  artistOptions,
  activeCount = 0,
  maxCount = 10,
  onClose,
  onPublishCard,
  onOpenCameraStudio,
  catalogueLookup,
}) => {
  const [targetKind, setTargetKind] = useState<SocialTargetKind>('TRACK');
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [caption, setCaption] = useState<string>('');

  const optionsList = useMemo(() => {
    if (targetKind === 'ALBUM') return albumOptions;
    if (targetKind === 'ARTIST') return artistOptions;
    return trackOptions;
  }, [targetKind, trackOptions, albumOptions, artistOptions]);

  const activeTarget = useMemo(() => {
    if (!selectedKey && targetKind === 'TRACK') return defaultTrackTarget;
    const found = optionsList.find((o) => o.key === selectedKey);
    return found?.target || optionsList[0]?.target || defaultTrackTarget;
  }, [optionsList, selectedKey, targetKind, defaultTrackTarget]);

  const targetSubjects = useMemo(() => optionsList.map((o) => o.target), [optionsList]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = caption.trim();
    if (!trimmed) return;
    const archetype: PostArchetype = activeTarget.kind === 'TRACK' ? 'TRACK_VINYL' : 'SPOTLIGHT_VISUAL';
    const ok = onPublishCard(archetype, activeTarget, trimmed);
    if (ok !== false) {
      setCaption('');
      onClose();
    }
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title="Publier un avis sur le Fil"
      description="Choisissez une œuvre ou un artiste, rédigez votre avis ou enregistrez une réaction vidéo 30 secondes"
      contentClassName="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#0D1018] border border-white/[0.1] p-5 space-y-4 focus:outline-none"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-semibold text-[#F4F5F7] truncate">
            Publier sur le Fil
          </h3>
          <p className="text-xs text-[#8F96A8] tabular-nums">
            Publications actives : {activeCount} / {maxCount}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="w-10 h-10 rounded-xl text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.06] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#090B11] border border-white/[0.06]">
            {([
              { id: 'TRACK', label: 'Chanson' },
              { id: 'ALBUM', label: 'Projet' },
              { id: 'ARTIST', label: 'Artiste' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => { setTargetKind(tab.id); setSelectedKey(''); }}
                className={`py-2 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  targetKind === tab.id ? 'bg-[#F4F5F7] text-[#0B0D12]' : 'text-[#8F96A8] hover:text-[#F4F5F7]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <StudioSearchableTargetDropdown
            selectedTarget={activeTarget}
            options={targetSubjects}
            onSelectTarget={(chosen) => {
              const match = optionsList.find(
                (o) => o.target.title === chosen.title && o.target.entityName === chosen.entityName
              );
              setSelectedKey(match?.key || '');
            }}
            variant="modal-surface"
            catalogueLookup={catalogueLookup}
          />
        </div>

        <textarea
          rows={3}
          maxLength={500}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder={`Votre avis sur « ${activeTarget.title} »…`}
          className="w-full rounded-xl bg-[#131722] border border-white/[0.08] px-3.5 py-2.5 text-sm text-[#F4F5F7] placeholder-[#6B7285] focus:outline-none focus:border-[#DE1B34] resize-none"
        />

        <button
          type="submit"
          disabled={!caption.trim()}
          className="w-full min-h-[44px] rounded-xl bg-[#DE1B34] hover:bg-[#c8182f] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>Publier l’avis</span>
        </button>
      </form>

      <div className="pt-3 border-t border-white/[0.07] grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => { onClose(); onOpenCameraStudio('DROP_MUSIC_30S', activeTarget); }}
          className="min-h-[44px] px-3 rounded-xl bg-[#131722] hover:bg-white/[0.08] border border-white/[0.08] text-[#F4F5F7] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Video className="w-3.5 h-3.5 text-[#DE1B34] shrink-0" strokeWidth={1.5} />
          <span>Vidéo 30 s</span>
        </button>
        <button
          type="button"
          onClick={() => { onClose(); onOpenCameraStudio('VOICE_OPINION_NO_MUSIC', activeTarget); }}
          className="min-h-[44px] px-3 rounded-xl bg-[#131722] hover:bg-white/[0.08] border border-white/[0.08] text-[#F4F5F7] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Mic className="w-3.5 h-3.5 text-[#8F96A8] shrink-0" strokeWidth={1.5} />
          <span>Avis micro</span>
        </button>
      </div>
    </AccessibleModal>
  );
};
