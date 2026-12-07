/**
 * Moteur de Royalties & Comptabilité Serveur en ENTIERS XAF CENTIMES (zéro dérive IEEE-754).
 * Applique la méthode du plus fort reste (Largest Remainder / Hamilton) pour garantir
 * que la somme des lignes ventilées est EXACTEMENT égale à la base répartissable au centime près.
 */

export interface IntegerWeightedItem {
  id: string;
  weight: number;
}

/**
 * Répartit `totalCentimes` (entier >= 0) exactement entre les éléments pondérés,
 * avec garantie mathématique stricte : sum(result.values()) === totalCentimes.
 */
export function distributeCentimesExact(
  totalCentimes: number,
  items: IntegerWeightedItem[]
): Map<string, number> {
  const result = new Map<string, number>();
  if (!Number.isSafeInteger(totalCentimes) || totalCentimes <= 0) {
    for (const item of items) result.set(item.id, 0);
    return result;
  }

  const positive = items.filter((i) => Number.isFinite(i.weight) && i.weight > 0);
  const weightSum = positive.reduce((s, i) => s + i.weight, 0);
  if (weightSum <= 0) {
    for (const item of items) result.set(item.id, 0);
    return result;
  }

  const shares = positive.map((item) => {
    const exact = (totalCentimes * item.weight) / weightSum;
    const floored = Math.floor(exact);
    return { id: item.id, floored, remainder: exact - floored };
  });

  let allocated = shares.reduce((s, x) => s + x.floored, 0);
  let remaining = totalCentimes - allocated;

  shares.sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a.id.localeCompare(b.id);
  });

  for (let i = 0; i < shares.length && remaining > 0; i++) {
    shares[i].floored += 1;
    remaining -= 1;
    allocated += 1;
  }

  for (const item of items) result.set(item.id, 0);
  for (const s of shares) {
    result.set(s.id, (result.get(s.id) ?? 0) + s.floored);
  }
  return result;
}

export interface IntegerRoyaltyPeriodInput {
  periodCode: string;
  /** Enveloppe totale ayants droit (60 % base nette) en centimes FCFA entiers. */
  rightsPoolCentimes: number;
  /** Report séquestre de la période précédente (en centimes FCFA). */
  previousEscrowCarryOverCentimes: number;
  /** Écoutes organiques UNIQUEMENT (les SPONSORED_STREAM sont strictement exclus de la BUGADA). */
  organicTracks: {
    trackId: string;
    title: string;
    artist: string;
    organicValidStreams: number;
    sponsoredStreamsExcluded: number;
  }[];
}

export interface IntegerRoyaltyPeriodSummary {
  periodCode: string;
  distributableCentimes: number;
  allocatedTotalCentimes: number;
  escrowCarryOverCentimes: number;
  bugadaTotalCentimes: number;
  masterTotalCentimes: number;
  lines: {
    trackId: string;
    title: string;
    artist: string;
    organicStreams: number;
    sponsoredStreamsExcluded: number;
    totalCentimes: number;
    masterCentimes: number; // 80% des 60% = 48%
    bugadaCentimes: number; // 20% des 60% = 12%
  }[];
}

/**
 * Calcule une clôture de période en entiers FCFA centimes avec séparation hermétique
 * ORGANIC_STREAM vs SPONSORED_STREAM et report explicite d'escrowCarryOverCentimes.
 */
export function computeExactIntegerRoyaltyPeriod(
  input: IntegerRoyaltyPeriodInput
): IntegerRoyaltyPeriodSummary {
  const distributableCentimes = Math.max(
    0,
    Math.round(input.rightsPoolCentimes) + Math.round(input.previousEscrowCarryOverCentimes)
  );

  const eligible = input.organicTracks.filter((t) => t.organicValidStreams > 0);
  if (eligible.length === 0 || distributableCentimes === 0) {
    return {
      periodCode: input.periodCode,
      distributableCentimes,
      allocatedTotalCentimes: 0,
      escrowCarryOverCentimes: distributableCentimes,
      bugadaTotalCentimes: 0,
      masterTotalCentimes: 0,
      lines: input.organicTracks.map((t) => ({
        trackId: t.trackId,
        title: t.title,
        artist: t.artist,
        organicStreams: t.organicValidStreams,
        sponsoredStreamsExcluded: t.sponsoredStreamsExcluded,
        totalCentimes: 0,
        masterCentimes: 0,
        bugadaCentimes: 0,
      })),
    };
  }

  const perTrack = distributeCentimesExact(
    distributableCentimes,
    eligible.map((t) => ({ id: t.trackId, weight: t.organicValidStreams }))
  );

  let bugadaTotalCentimes = 0;
  let masterTotalCentimes = 0;

  const lines = input.organicTracks.map((t) => {
    const totalCentimes = perTrack.get(t.trackId) ?? 0;
    // Répartition 60/40 : dans l'enveloppe ayants droit (60 %), 80 % Master (48 %) / 20 % BUGADA (12 %)
    const split = distributeCentimesExact(totalCentimes, [
      { id: 'master', weight: 80 },
      { id: 'bugada', weight: 20 },
    ]);
    const masterCentimes = split.get('master') ?? 0;
    const bugadaCentimes = split.get('bugada') ?? 0;
    masterTotalCentimes += masterCentimes;
    bugadaTotalCentimes += bugadaCentimes;

    return {
      trackId: t.trackId,
      title: t.title,
      artist: t.artist,
      organicStreams: t.organicValidStreams,
      sponsoredStreamsExcluded: t.sponsoredStreamsExcluded,
      totalCentimes,
      masterCentimes,
      bugadaCentimes,
    };
  });

  return {
    periodCode: input.periodCode,
    distributableCentimes,
    allocatedTotalCentimes: masterTotalCentimes + bugadaTotalCentimes,
    escrowCarryOverCentimes: distributableCentimes - (masterTotalCentimes + bugadaTotalCentimes),
    bugadaTotalCentimes,
    masterTotalCentimes,
    lines,
  };
}
