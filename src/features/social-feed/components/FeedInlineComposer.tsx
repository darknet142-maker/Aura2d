import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, Mic, Send, ShieldAlert, Video, X } from 'lucide-react';
import { CoverArtwork } from '../../../components/CoverArtwork';
import { detectLinksOrScriptsPreview } from '../../../shared/security/contentSanitizerAndCensor';
import type {
  ComposerSelectableOption,
  PostArchetype,
  SocialTargetKind,
  SocialTargetSubject,
  StudioAudioCaptureMode,
} from '../types/social-feed.types';
import type { TargetAudioLookupItem } from '../hooks/useTargetDropAudioPreview';
import { StudioSearchableTargetDropdown } from './StudioSearchableTargetDropdown';
import { FeedAvatar } from './FeedAvatar';

const MAX_POST_CHARS = 500;

export interface FeedInlineComposerProps {
  currentUserAvatar: string;
  currentUserName: string;
  defaultTrackTarget: SocialTargetSubject;
  trackOptions: ComposerSelectableOption[];
  albumOptions: ComposerSelectableOption[];
  artistOptions: ComposerSelectableOption[];
  catalogueLookup?: TargetAudioLookupItem[];
  onPublishCard: (archetype: PostArchetype, target: SocialTargetSubject, caption: string) => boolean | void;
  onOpenCameraStudio: (mode: StudioAudioCaptureMode, target: SocialTargetSubject) => void;
}

export const FeedInlineComposer: React.FC<FeedInlineComposerProps> = ({
  currentUserAvatar,
  currentUserName,
  defaultTrackTarget,
  trackOptions,
  albumOptions,
  artistOptions,
  catalogueLookup,
  onPublishCard,
  onOpenCameraStudio,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [targetKind, setTargetKind] = useState<SocialTargetKind>('TRACK');
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [policyConfirmedForText, setPolicyConfirmedForText] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const policyCheck = useMemo(() => detectLinksOrScriptsPreview(caption), [caption]);
  const needsPolicyConfirm =
    policyCheck.hasViolation && policyConfirmedForText !== caption.trim();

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

  const openExpanded = () => {
    setExpanded(true);
    window.setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = caption.trim();
    if (!trimmed) return;
    if (policyCheck.hasViolation && policyConfirmedForText !== trimmed) {
      setPolicyConfirmedForText(trimmed);
      return;
    }
    const archetype: PostArchetype = activeTarget.kind === 'TRACK' ? 'TRACK_VINYL' : 'SPOTLIGHT_VISUAL';
    const ok = onPublishCard(archetype, activeTarget, trimmed);
    if (ok !== false) {
      setCaption('');
      setPolicyConfirmedForText(null);
      setPickerOpen(false);
      setExpanded(false);
    }
  };

  if (!expanded) {
    return (
      <section
        aria-label="Prendre la parole sur React"
        className="rounded-[22px] bg-[#0D1015] border border-white/[0.1] p-3 flex items-center gap-2.5"
      >
        <div className="rounded-full p-[1.5px] border border-[#22E545]/60 shrink-0">
          <FeedAvatar initials={currentUserAvatar || 'DR'} size="md" />
        </div>
        <button
          type="button"
          onClick={openExpanded}
          className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-full bg-[#151820] hover:bg-[#1B1F2A] border border-white/[0.07] text-left text-xs sm:text-sm text-[#8E95A8] hover:text-white truncate transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#22E545]"
        >
          Réagir à « {defaultTrackTarget.title} » ou lancer un sujet…
        </button>
        <button
          type="button"
          onClick={() => onOpenCameraStudio('DROP_MUSIC_30S', defaultTrackTarget)}
          aria-label={`Enregistrer un React vidéo 30 secondes sur ${defaultTrackTarget.title}`}
          className="min-h-[42px] px-3 sm:px-3.5 shrink-0 rounded-full bg-[#122216] hover:bg-[#18301E] border border-[#22E545] text-[#6BF27E] text-xs font-black flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#22E545]"
        >
          <Video className="w-4 h-4 text-[#22E545]" strokeWidth={2.2} />
          <span className="hidden sm:inline">React 30s</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenCameraStudio('VOICE_OPINION_NO_MUSIC', defaultTrackTarget)}
          aria-label={`Enregistrer un React audio sur ${defaultTrackTarget.title}`}
          className="w-11 h-11 shrink-0 rounded-full bg-[#151820] hover:bg-white/[0.08] border border-white/[0.08] text-[#22E545] flex items-center justify-center transition active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#22E545]"
        >
          <Mic className="w-4 h-4" strokeWidth={1.8} />
        </button>
      </section>
    );
  }

  return (
    <form
      onSubmit={handlePublish}
      aria-label="Rédiger un avis musical"
      className="rounded-2xl bg-[#0D1018] border border-white/[0.12] p-4 space-y-3"
    >
      <div className="flex items-start gap-3">
        <FeedAvatar initials={currentUserAvatar || 'DR'} size="md" />
        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F4F5F7] truncate">{currentUserName}</span>
            <button
              type="button"
              onClick={() => { setExpanded(false); setPickerOpen(false); }}
              aria-label="Fermer la zone de publication"
              className="w-8 h-8 -mr-1 rounded-lg text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.06] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          <textarea
            ref={textareaRef}
            rows={3}
            maxLength={MAX_POST_CHARS}
            value={caption}
            onChange={(e) => {
              setCaption(e.target.value);
              if (policyConfirmedForText) setPolicyConfirmedForText(null);
            }}
            placeholder={`Qu’avez-vous pensé de « ${activeTarget.title} » ? Lancez la discussion…`}
            className="w-full rounded-xl bg-[#131722] border border-white/[0.08] px-3.5 py-2.5 text-sm text-[#F4F5F7] placeholder-[#6B7285] focus:outline-none focus:border-[#DE1B34] resize-none leading-relaxed"
          />

          {policyCheck.hasViolation && (
            <div
              role="alert"
              data-testid="fil-composer-policy-warning"
              className={`rounded-xl border px-3 py-2.5 text-xs space-y-1 ${
                policyCheck.hasScripts
                  ? 'bg-rose-500/15 border-rose-500/45 text-rose-100'
                  : 'bg-amber-500/12 border-amber-400/45 text-amber-100'
              }`}
            >
              <div className="flex items-center gap-1.5 font-extrabold">
                {policyCheck.hasScripts ? (
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {policyCheck.hasScripts
                    ? 'Avertissement Sécurité : script ou code détecté (interdit)'
                    : 'Avertissement Politique DROP : lien externe détecté (interdit)'}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">
                La publication de liens ou de scripts ne correspond pas à notre politique. Si vous publiez quand même,
                l’élément sera automatiquement converti en texte brut chiffré/flouté (non cliquable, non exécutable) et
                transmis automatiquement aux administrateurs pour vérification.
              </p>
            </div>
          )}

          {/* Œuvre liée sélectionnée */}
          <div className="rounded-xl bg-[#131722] border border-white/[0.07] p-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-white/[0.08]">
                  <CoverArtwork
                    artworkType={activeTarget.artworkType}
                    coverUrl={activeTarget.cover}
                    title={activeTarget.title}
                    artist={activeTarget.entityName}
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F4F5F7] truncate">{activeTarget.title}</p>
                  <p className="text-[11px] text-[#8F96A8] truncate">{activeTarget.entityName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-[#C9CED9] hover:text-[#F4F5F7] hover:bg-white/[0.06] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>Changer</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${pickerOpen ? 'rotate-180' : ''}`} strokeWidth={1.5} />
              </button>
            </div>

            {pickerOpen && (
              <div className="space-y-2 pt-2 border-t border-white/[0.07]">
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
                      className={`py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer ${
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
                    setPickerOpen(false);
                  }}
                  variant="modal-surface"
                  catalogueLookup={catalogueLookup}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Barre d'actions publication */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenCameraStudio('DROP_MUSIC_30S', activeTarget)}
            className="min-h-[40px] px-3 rounded-xl bg-[#131722] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-[#E6E8EE] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Video className="w-3.5 h-3.5 text-[#DE1B34]" strokeWidth={1.5} />
            <span>Réact 30 s</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenCameraStudio('VOICE_OPINION_NO_MUSIC', activeTarget)}
            className="min-h-[40px] px-3 rounded-xl bg-[#131722] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-[#E6E8EE] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5 text-[#8F96A8]" strokeWidth={1.5} />
            <span className="hidden sm:inline">Avis micro</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {caption.length > 400 && (
            <span className="text-[11px] text-[#8F96A8] tabular-nums">
              {caption.length}/{MAX_POST_CHARS}
            </span>
          )}
          <button
            type="submit"
            disabled={!caption.trim()}
            className={`min-h-[40px] px-4 rounded-xl disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
              policyCheck.hasViolation
                ? needsPolicyConfirm
                  ? 'bg-amber-500 hover:bg-amber-400 text-[#080A0F] font-extrabold'
                  : 'bg-rose-600 hover:bg-rose-500 text-white font-extrabold'
                : 'bg-[#22E545] hover:bg-[#32EE54] text-[#051808] font-black'
            }`}
          >
            <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>
              {policyCheck.hasViolation
                ? needsPolicyConfirm
                  ? 'Avertissement : continuer'
                  : 'Publier quand même (censuré)'
                : 'Publier'}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
};
