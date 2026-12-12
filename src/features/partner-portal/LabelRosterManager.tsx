import React, { useCallback, useEffect, useId, useState } from 'react';
import { Loader2, Plus, Trash2, UploadCloud, Users } from 'lucide-react';

export interface LabelRosterArtistItem {
  id: string;
  labelPortalId: string;
  artistName: string;
  stageBio: string;
  royaltySplitPct: number;
  contractStatus: 'ACTIVE' | 'DEVELOPMENT' | 'ARCHIVED';
  notes: string;
  createdAtIso: string;
}

export interface LabelRosterManagerProps {
  token: string;
  labelName: string;
  publishedTracks: { id: string; title: string; artist: string; realPlays: number; netPartnerRevenueFcfa: number }[];
  onNotice: (msg: string) => void;
  onQuickSubmitForArtist?: (artistName: string) => void;
}

const STATUS_BADGE: Record<LabelRosterArtistItem['contractStatus'], { label: string; cls: string }> = {
  ACTIVE: {
    label: 'Contrat actif',
    cls: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
  },
  DEVELOPMENT: {
    label: 'En développement',
    cls: 'bg-sky-500/15 border-sky-400/35 text-sky-300',
  },
  ARCHIVED: {
    label: 'Archivé',
    cls: 'bg-white/10 border-white/15 text-[#94A3B8]',
  },
};

export const LabelRosterManager: React.FC<LabelRosterManagerProps> = ({
  token,
  labelName,
  publishedTracks,
  onNotice,
  onQuickSubmitForArtist,
}) => {
  const [artists, setArtists] = useState<LabelRosterArtistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [artistName, setArtistName] = useState('');
  const [royaltySplitPct, setRoyaltySplitPct] = useState('50');
  const [contractStatus, setContractStatus] = useState<'ACTIVE' | 'DEVELOPMENT' | 'ARCHIVED'>('ACTIVE');
  const [stageBio, setStageBio] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const nameId = useId();
  const splitId = useId();
  const statusId = useId();
  const bioId = useId();

  const loadRoster = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/partner/me/roster', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { artists?: LabelRosterArtistItem[] };
      setArtists(data.artists || []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  const handleAddArtist = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (artistName.trim().length < 2) {
      setErrorMsg('Indiquez le nom de scène de l’artiste à ajouter au roster.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/partner/me/roster', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          artistName: artistName.trim(),
          royaltySplitPct: Math.max(0, Math.min(100, Number(royaltySplitPct) || 50)),
          contractStatus,
          stageBio: stageBio.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setErrorMsg(data.message || 'Impossible d’ajouter cet artiste.');
        return;
      }
      setArtistName('');
      setStageBio('');
      onNotice(`Artiste « ${artistName.trim()} » ajouté au roster de ${labelName}.`);
      await loadRoster();
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (item: LabelRosterArtistItem) => {
    setDeletingId(item.id);
    try {
      const res = await fetch(`/api/partner/me/roster/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        onNotice(`${item.artistName} retiré du roster.`);
        await loadRoster();
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="space-y-5" aria-label="Gestion Multi-Artistes du Label">
      <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 space-y-1.5">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-300">
          <Users className="w-4 h-4" aria-hidden="true" />
          <span>Roster Multi-Artistes — {labelName}</span>
        </div>
        <h2 className="text-lg font-black text-white">
          Pilotez plusieurs artistes depuis un seul espace Label / Maison de Disque
        </h2>
        <p className="text-xs text-[#94A3B8]">
          Ajoutez tous les artistes produits par votre structure, suivez leurs écoutes réelles et soumettez leurs titres sur DROP avec la bonne répartition de droits.
        </p>
      </div>

      <form
        onSubmit={handleAddArtist}
        className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 space-y-4"
      >
        <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#DE1B34]" aria-hidden="true" />
          <span>Ajouter un artiste au roster</span>
        </h3>

        {errorMsg && (
          <div role="alert" className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label htmlFor={nameId} className="block text-xs font-bold text-[#CBD5E1]">
              Nom de l’artiste
            </label>
            <input
              id={nameId}
              type="text"
              required
              value={artistName}
              onChange={(e) => setArtistName(e.target.value)}
              placeholder="Ex : Eboloko, Koba 241..."
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor={splitId} className="block text-xs font-bold text-[#CBD5E1]">
              Part artiste interne (%)
            </label>
            <input
              id={splitId}
              type="number"
              min={0}
              max={100}
              value={royaltySplitPct}
              onChange={(e) => setRoyaltySplitPct(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor={statusId} className="block text-xs font-bold text-[#CBD5E1]">
              Statut contractuel
            </label>
            <select
              id={statusId}
              value={contractStatus}
              onChange={(e) =>
                setContractStatus(e.target.value as 'ACTIVE' | 'DEVELOPMENT' | 'ARCHIVED')
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white"
            >
              <option value="ACTIVE">Contrat actif</option>
              <option value="DEVELOPMENT">En développement</option>
              <option value="ARCHIVED">Archivé</option>
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor={bioId} className="block text-xs font-bold text-[#CBD5E1]">
            Présentation / univers artistique (optionnel)
          </label>
          <input
            id={bioId}
            type="text"
            value={stageBio}
            onChange={(e) => setStageBio(e.target.value)}
            placeholder="Style musical, projets en préparation, infos booking..."
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] px-5 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          <span>Enregistrer dans mon roster</span>
        </button>
      </form>

      {/* Grille des artistes gérés */}
      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#94A3B8]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Chargement du roster multi-artistes…</span>
        </div>
      ) : artists.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#0D1018] border border-dashed border-white/15 text-center text-xs text-[#94A3B8]">
          Aucun artiste enregistré dans votre roster pour le moment. Ajoutez vos artistes ci-dessus pour centraliser leurs catalogues et revenus.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {artists.map((a) => {
            const st = STATUS_BADGE[a.contractStatus];
            const matchingTracks = publishedTracks.filter(
              (t) => t.artist.toLowerCase().includes(a.artistName.toLowerCase())
            );
            const totalStreams = matchingTracks.reduce((sum, t) => sum + t.realPlays, 0);
            const totalNet = matchingTracks.reduce((sum, t) => sum + t.netPartnerRevenueFcfa, 0);

            return (
              <article
                key={a.id}
                className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-white">{a.artistName}</h4>
                      <p className="text-[11px] text-[#94A3B8]">
                        Part artiste : <strong className="text-emerald-300">{a.royaltySplitPct}%</strong> • Ajouté le{' '}
                        {new Date(a.createdAtIso).toLocaleDateString('fr-FR')}
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${st.cls}`}>
                      {st.label}
                    </span>
                  </div>
                  {a.stageBio && <p className="text-xs text-[#CBD5E1]">{a.stageBio}</p>}
                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div className="p-2 rounded-xl bg-[#07090F] border border-white/[0.06]">
                      <span className="text-[#8A93A8] block text-[10px]">Titres DROP</span>
                      <strong className="text-white tabular-nums">{matchingTracks.length}</strong>
                    </div>
                    <div className="p-2 rounded-xl bg-[#07090F] border border-white/[0.06]">
                      <span className="text-[#8A93A8] block text-[10px]">Streams réels</span>
                      <strong className="text-sky-300 tabular-nums">{totalStreams}</strong>
                    </div>
                    <div className="p-2 rounded-xl bg-[#07090F] border border-white/[0.06]">
                      <span className="text-[#8A93A8] block text-[10px]">Net FCFA</span>
                      <strong className="text-amber-300 tabular-nums">
                        {totalNet.toLocaleString('fr-FR')} F
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  {onQuickSubmitForArtist ? (
                    <button
                      type="button"
                      onClick={() => onQuickSubmitForArtist(a.artistName)}
                      className="min-h-[36px] px-3 rounded-xl bg-white/[0.07] hover:bg-[#DE1B34] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Soumettre un titre</span>
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    disabled={deletingId === a.id}
                    onClick={() => void handleRemove(a)}
                    aria-label={`Retirer ${a.artistName} du roster`}
                    className="min-w-[36px] min-h-[36px] rounded-xl bg-white/[0.04] hover:bg-rose-500/20 text-[#94A3B8] hover:text-rose-300 flex items-center justify-center cursor-pointer transition"
                  >
                    {deletingId === a.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
