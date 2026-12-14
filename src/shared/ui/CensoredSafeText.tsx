import React from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { parseCensoredTextSegments } from '../security/contentSanitizerAndCensor';

export interface CensoredSafeTextProps {
  text: string;
  className?: string;
  /**
   * Si true (contenu explicitement validé par un Administrateur), on n'applique pas la
   * ré-censure côté client sur les liens approuvés, tout en gardant un rendu 100% texte non cliquable.
   */
  approvedByAdmin?: boolean;
}

/**
 * Affiche un texte utilisateur en toute sécurité :
 * - Zéro balise <a>, zéro dangerouslySetInnerHTML, zéro exécution de script.
 * - Chaque lien ou script censuré apparaît sous forme de pilule floutée, chiffrée,
 *   non sélectionnable (`select-none`) et non cliquable (`pointer-events-none`).
 */
export const CensoredSafeText: React.FC<CensoredSafeTextProps> = ({
  text,
  className = '',
  approvedByAdmin = false,
}) => {
  const segments = parseCensoredTextSegments(text, !approvedByAdmin);

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.type === 'TEXT') {
          return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
        }

        const isScript = seg.kind === 'SCRIPT';
        return (
          <span
            key={idx}
            data-testid={isScript ? 'drop-censored-script-pill' : 'drop-censored-link-pill'}
            aria-label={
              isScript
                ? 'Script neutralisé et censuré par la sécurité DROP'
                : 'Lien externe chiffré et masqué par la politique DROP'
            }
            className={`inline-flex items-center gap-1 mx-0.5 px-2 py-0.5 rounded-md border align-middle select-none pointer-events-none ${
              isScript
                ? 'bg-[#FFF0F4] border-[#FF4775]/40 text-[#BE1847]'
                : 'bg-amber-500/12 border-[#F59E0B]/40 text-[#B45309]'
            }`}
          >
            {isScript ? (
              <ShieldAlert className="w-3 h-3 text-[#E0285A] shrink-0" aria-hidden="true" />
            ) : (
              <Lock className="w-3 h-3 text-[#B45309] shrink-0" aria-hidden="true" />
            )}
            <span className="text-[10px] font-bold uppercase tracking-wider">
              {isScript ? 'Script bloqué' : 'Lien masqué'}
            </span>
            <span
              aria-hidden="true"
              className="font-mono text-[10px] tracking-widest opacity-80 blur-[3px] select-none"
            >
              {seg.cipher}
            </span>
          </span>
        );
      })}
    </span>
  );
};
