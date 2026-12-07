const compactFrFormatter = new Intl.NumberFormat('fr-FR', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const integerFrFormatter = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 0,
});

const shortDateFrFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

export function formatDurationSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatDurationAccessibleText(currentSeconds: number, totalSeconds: number): string {
  const safeCur = Math.max(0, Math.floor(Number.isFinite(currentSeconds) ? currentSeconds : 0));
  const safeTot = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const curM = Math.floor(safeCur / 60);
  const curS = safeCur % 60;
  const totM = Math.floor(safeTot / 60);
  const totS = safeTot % 60;
  return `${curM} minute${curM > 1 ? 's' : ''} ${curS} seconde${curS > 1 ? 's' : ''} sur ${totM} minute${totM > 1 ? 's' : ''} ${totS} seconde${totS > 1 ? 's' : ''}`;
}

export function formatCompactCount(count: number): string {
  if (!Number.isFinite(count) || count < 0) return '0';
  if (count < 1000) return integerFrFormatter.format(Math.floor(count));
  return compactFrFormatter.format(count);
}

export function formatCurrencyFcfa(amountFcfa: number): string {
  if (!Number.isFinite(amountFcfa)) return '0 FCFA';
  return `${integerFrFormatter.format(Math.round(amountFcfa))} FCFA`;
}

export function formatSafeDateFr(value: string | number | Date | null | undefined, fallback = 'Date récente'): string {
  if (!value) return fallback;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return shortDateFrFormatter.format(date);
}
