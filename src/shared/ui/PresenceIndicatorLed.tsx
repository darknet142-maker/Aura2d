import React from 'react';

export interface PresenceIndicatorLedProps {
  isOnline: boolean;
  /** Taille visuelle de la diode témoin */
  size?: 'sm' | 'md';
  /** Affiche le texte "En ligne" / "Hors ligne" à côté de la lumière */
  showLabel?: boolean;
  /** Infobulle optionnelle (ex. heure de dernière connexion / déconnexion) */
  title?: string;
  className?: string;
}

/**
 * Témoin lumineux temps réel (diode LED) :
 * - Allumé vert émeraude lorsque l'utilisateur est connecté à l'application
 * - Éteint gris ardoise dès qu'il se déconnecte ou ferme sa session
 */
export const PresenceIndicatorLed: React.FC<PresenceIndicatorLedProps> = ({
  isOnline,
  size = 'md',
  showLabel = false,
  title,
  className = '',
}) => {
  const dotSize = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';
  const statusText = isOnline ? 'En ligne' : 'Hors ligne';
  const accessibleLabel = isOnline
    ? 'Témoin lumineux allumé : utilisateur connecté en direct'
    : 'Témoin lumineux éteint : utilisateur déconnecté';

  return (
    <span
      role="status"
      aria-label={accessibleLabel}
      title={title || statusText}
      className={`inline-flex items-center gap-1.5 shrink-0 ${className}`}
    >
      <span className="relative inline-flex items-center justify-center shrink-0">
        {isOnline && (
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-emerald-400/55 animate-ping motion-reduce:animate-none"
          />
        )}
        <span
          aria-hidden="true"
          className={`relative rounded-full transition-all duration-200 ${dotSize} ${
            isOnline
              ? 'bg-emerald-400 ring-2 ring-emerald-400/30 shadow-[0_0_9px_rgba(52,211,153,0.9)]'
              : 'bg-zinc-700/90 border border-white/15 shadow-none'
          }`}
        />
      </span>
      {showLabel && (
        <span
          className={`text-[10.5px] font-bold tracking-tight ${
            isOnline ? 'text-emerald-300' : 'text-[#8C93A6]'
          }`}
        >
          {statusText}
        </span>
      )}
    </span>
  );
};
