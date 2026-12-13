/**
 * Moteur partagé de détection, neutralisation en texte brut et chiffrement/censure
 * des liens externes et scripts malveillants (Client + Serveur — zéro dépendance).
 *
 * Garanties de sécurité :
 * 1. Aucun script HTML/JS/SQL/template ne peut jamais s'exécuter : tout est converti en texte inerte.
 * 2. Tout lien (https://, www., google.com, bit.ly/..., IP, google[.]com) ou script est remplacé
 *    dans la version publique par un jeton chiffré irréversible `⟦DROP_CENSORED:KIND:CIPHER⟧`.
 * 3. Le texte brut original n'est JAMAIS exposé au public tant qu'un Admin n'a pas explicitement
 *    approuvé le contenu (et un script reste toujours rendu en texte brut non exécutable).
 */

export type CensoredViolationKind = 'LINK' | 'SCRIPT';

export interface DetectedContentViolation {
  kind: CensoredViolationKind;
  original: string;
  cipher: string;
}

export interface ContentSanitizationResult {
  hasViolation: boolean;
  hasLinks: boolean;
  hasScripts: boolean;
  detectedItems: DetectedContentViolation[];
  /** Texte public sûr : liens/scripts remplacés par jetons chiffrés non cliquables. */
  publicSafeText: string;
  /** Texte brut neutralisé (contrôle retiré) réservé à l'inspection Admin uniquement. */
  rawPreservedForAdmin: string;
}

export type CensoredTextSegment =
  | { type: 'TEXT'; value: string }
  | { type: 'CENSORED'; kind: CensoredViolationKind; cipher: string };

const CENSOR_TOKEN_REGEX = /⟦DROP_CENSORED:(LINK|SCRIPT):([^⟧]+)⟧/g;

// Alphabet de glyphes cryptés visuellement indiscernables (impossible à inverser)
const CIPHER_GLYPHS = '▓▒░█╳◈◆❖✦⬡⬢⟐';

function generateIrreversibleCipher(input: string, kind: CensoredViolationKind): string {
  // Hachage déterministe non réversible (FNV-1a 32-bit) -> chaîne chiffrée de 8 à 12 glyphes
  let hash = 0x811c9dc5;
  const seed = `${kind}::${input.length}::${input}`;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const targetLen = Math.min(12, Math.max(7, Math.ceil(input.length * 0.6)));
  let out = '';
  let state = hash || 0x9e3779b9;
  for (let i = 0; i < targetLen; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    out += CIPHER_GLYPHS[state % CIPHER_GLYPHS.length];
  }
  return out;
}

// Liste des TLDs réels courants + Afrique centrale + raccourcisseurs (évite les faux positifs sur "2.5K" ou "v1.2")
const TLD_LIST =
  'com|net|org|io|co|fr|ga|cm|cd|cg|ci|sn|ma|tn|dz|be|ch|ca|uk|us|de|es|it|pt|nl|eu|tv|me|gg|ly|app|dev|ai|xyz|info|biz|site|online|shop|store|link|click|club|live|pro|vip|top|cc|to|sh|gl|gd|is|ru|cn|jp|br|in|za|ng|ke|gh|edu|gov|mil|news|media|music|audio|video|cloud|tech|space|world|africa';

interface MatchSpan {
  start: number;
  end: number;
  kind: CensoredViolationKind;
  original: string;
}

const SCRIPT_PATTERNS: RegExp[] = [
  // Balises <script>...</script> complètes ou tronquées
  /<script\b[^>]*>[\s\S]*?(?:<\/script>|$)/gi,
  // Balises HTML potentiellement dangereuses ou injectées (<iframe, <svg, <img, <a, <object, <embed, <style, <form...)
  /<\/?(?:iframe|object|embed|svg|img|a|style|form|input|button|link|meta|base|body|html|video|audio|math|details|marquee)\b[^>]*>/gi,
  // Pseudo-protocoles exécutables
  /\b(?:javascript|vbscript|livescript|mocha)\s*:[^\s"'<>]*/gi,
  /\bdata\s*:\s*(?:text\/html|application\/(?:javascript|xhtml|xml)|image\/svg\+xml)[^\s"'<>]*/gi,
  // Attributs d'événements JS inline (onclick=, onerror=, onload=...)
  /\bon(?:click|dblclick|error|load|unload|mouseover|mouseenter|mouseleave|mousedown|mouseup|focus|blur|change|input|submit|keydown|keyup|keypress|touchstart|animationstart|toggle)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
  // Appels JS / DOM dangereux
  /\b(?:eval|Function|setTimeout|setInterval|execScript)\s*\([^)]*\)/gi,
  /\b(?:document\.(?:cookie|write|domain|location)|window\.(?:location|open|eval)|localStorage\.|sessionStorage\.|XMLHttpRequest)\b[^\s]*/gi,
  // Injections de templates ou SQL
  /\{\{[\s\S]{1,160}?\}\}/g,
  /\$\{[\s\S]{1,160}?\}/g,
  /\b(?:UNION\s+(?:ALL\s+)?SELECT|DROP\s+TABLE|DELETE\s+FROM|ALTER\s+TABLE|INSERT\s+INTO)\b[^;\n]*/gi,
];

const LINK_PATTERNS: RegExp[] = [
  // URLs complètes avec protocole (http, https, ftp, mailto, tel, ws)
  /\b(?:https?|ftp|ftps|wss?):\/\/[^\s<>"'`)\]]+/gi,
  /\bmailto:[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi,
  // Adresses www.*
  /\bwww\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]+)+(?:\/[^\s<>"'`)\]]*)?/gi,
  // Domaines nus (ex: google.com, bit.ly/abc, t.me/user, wa.me/241..., youtube.com/watch?v=...)
  new RegExp(
    `(?<![a-z0-9@._/-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:${TLD_LIST})(?::\\d{2,5})?(?:\\/[^\\s<>"'\`\\)\\]]*)?(?![a-z0-9_-])`,
    'gi'
  ),
  // Domaines obfusqués volontairement (ex: google[.]com, google (dot) com, google [dot] fr)
  new RegExp(
    `(?<![a-z0-9@._/-])[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\s*(?:\\[\\.\\]|\\(\\.\\)|\\[dot\\]|\\(dot\\)|\\s+dot\\s+)\\s*(?:${TLD_LIST})(?:\\/[^\\s<>"'\`\\)\\]]*)?`,
    'gi'
  ),
  // Adresses IPv4 publiques (ex: 192.168.1.1 ou 8.8.8.8/login)
  /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?::\d{1,5})?(?:\/[^\s<>"'`)\]]*)?\b/g,
];

function stripControlChars(raw: string): string {
  // Retire les caractères de contrôle invisibles sauf retour à la ligne et tabulation
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127)) {
      out += raw[i];
    }
  }
  return out;
}

function collectNonOverlappingSpans(text: string): MatchSpan[] {
  const candidates: MatchSpan[] = [];

  const scan = (patterns: RegExp[], kind: CensoredViolationKind) => {
    for (const pattern of patterns) {
      const rx = new RegExp(pattern.source, pattern.flags);
      let m: RegExpExecArray | null = rx.exec(text);
      while (m !== null) {
        const matched = m[0];
        if (matched && matched.trim().length > 0) {
          candidates.push({
            start: m.index,
            end: m.index + matched.length,
            kind,
            original: matched,
          });
        }
        if (matched.length === 0) {
          rx.lastIndex += 1;
        }
        m = rx.exec(text);
      }
    }
  };

  // On scanne les scripts en premier (priorité maximale sur les URLs contenues dans un script)
  scan(SCRIPT_PATTERNS, 'SCRIPT');
  scan(LINK_PATTERNS, 'LINK');

  if (candidates.length === 0) return [];

  // Tri : début croissant, puis priorité SCRIPT > LINK, puis longueur décroissante
  candidates.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (a.kind !== b.kind) return a.kind === 'SCRIPT' ? -1 : 1;
    return b.end - a.end;
  });

  const merged: MatchSpan[] = [];
  for (const span of candidates) {
    const prev = merged[merged.length - 1];
    if (!prev || span.start >= prev.end) {
      merged.push(span);
    } else if (span.end > prev.end) {
      // Extension du span englobant (si un script englobe un lien, on garde SCRIPT)
      prev.end = span.end;
      prev.original = text.slice(prev.start, prev.end);
      if (span.kind === 'SCRIPT') prev.kind = 'SCRIPT';
    }
  }
  return merged;
}

/**
 * Analyse, neutralise en texte brut et censure tout lien ou script détecté.
 */
export function sanitizeAndCensorContent(rawInput: string): ContentSanitizationResult {
  const cleanedRaw = stripControlChars(String(rawInput || ''));
  const spans = collectNonOverlappingSpans(cleanedRaw);

  if (spans.length === 0) {
    return {
      hasViolation: false,
      hasLinks: false,
      hasScripts: false,
      detectedItems: [],
      publicSafeText: cleanedRaw,
      rawPreservedForAdmin: cleanedRaw,
    };
  }

  let publicSafeText = '';
  let cursor = 0;
  const detectedItems: DetectedContentViolation[] = [];
  let hasLinks = false;
  let hasScripts = false;

  for (const span of spans) {
    publicSafeText += cleanedRaw.slice(cursor, span.start);
    const cipher = generateIrreversibleCipher(span.original, span.kind);
    detectedItems.push({
      kind: span.kind,
      original: span.original,
      cipher,
    });
    if (span.kind === 'LINK') hasLinks = true;
    if (span.kind === 'SCRIPT') hasScripts = true;
    publicSafeText += `⟦DROP_CENSORED:${span.kind}:${cipher}⟧`;
    cursor = span.end;
  }
  publicSafeText += cleanedRaw.slice(cursor);

  return {
    hasViolation: true,
    hasLinks,
    hasScripts,
    detectedItems,
    publicSafeText,
    rawPreservedForAdmin: cleanedRaw,
  };
}

/**
 * Vérification rapide côté UI (affichage immédiat de l'avertissement avant publication).
 */
export function detectLinksOrScriptsPreview(rawInput: string): {
  hasViolation: boolean;
  hasLinks: boolean;
  hasScripts: boolean;
  count: number;
} {
  const result = sanitizeAndCensorContent(rawInput);
  return {
    hasViolation: result.hasViolation,
    hasLinks: result.hasLinks,
    hasScripts: result.hasScripts,
    count: result.detectedItems.length,
  };
}

/**
 * Découpe un texte public contenant des jetons `⟦DROP_CENSORED:...⟧` en segments
 * rendables en toute sécurité par React (sans jamais créer de lien `<a>` ni exécuter de code).
 */
export function parseCensoredTextSegments(
  input: string,
  enforceClientDefenseInDepth = true
): CensoredTextSegment[] {
  const raw = String(input || '');
  // Si le texte n'a pas encore été filtré côté serveur (ex: données locales/héritées),
  // on applique le filtre de défense en profondeur sans toucher aux jetons déjà censurés.
  const segments: CensoredTextSegment[] = [];
  const rx = new RegExp(CENSOR_TOKEN_REGEX.source, 'g');
  let cursor = 0;
  let match: RegExpExecArray | null = rx.exec(raw);

  const pushPlainText = (plain: string) => {
    if (!plain) return;
    if (!enforceClientDefenseInDepth) {
      segments.push({ type: 'TEXT', value: plain });
      return;
    }
    const res = sanitizeAndCensorContent(plain);
    if (!res.hasViolation) {
      segments.push({ type: 'TEXT', value: plain });
      return;
    }
    const innerRx = new RegExp(CENSOR_TOKEN_REGEX.source, 'g');
    let innerCursor = 0;
    let innerMatch: RegExpExecArray | null = innerRx.exec(res.publicSafeText);
    while (innerMatch !== null) {
      if (innerMatch.index > innerCursor) {
        segments.push({
          type: 'TEXT',
          value: res.publicSafeText.slice(innerCursor, innerMatch.index),
        });
      }
      segments.push({
        type: 'CENSORED',
        kind: innerMatch[1] === 'SCRIPT' ? 'SCRIPT' : 'LINK',
        cipher: innerMatch[2],
      });
      innerCursor = innerMatch.index + innerMatch[0].length;
      innerMatch = innerRx.exec(res.publicSafeText);
    }
    if (innerCursor < res.publicSafeText.length) {
      segments.push({
        type: 'TEXT',
        value: res.publicSafeText.slice(innerCursor),
      });
    }
  };

  while (match !== null) {
    if (match.index > cursor) {
      pushPlainText(raw.slice(cursor, match.index));
    }
    segments.push({
      type: 'CENSORED',
      kind: match[1] === 'SCRIPT' ? 'SCRIPT' : 'LINK',
      cipher: match[2],
    });
    cursor = match.index + match[0].length;
    match = rx.exec(raw);
  }
  if (cursor < raw.length) {
    pushPlainText(raw.slice(cursor));
  }

  return segments;
}

/**
 * Neutralise un texte pour l'affichage brut côté Admin (jamais exécutable, purement texte).
 */
export function formatPlainTextForAdminInspection(raw: string): string {
  return stripControlChars(String(raw || ''));
}
