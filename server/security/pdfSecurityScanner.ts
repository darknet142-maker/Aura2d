/**
 * Scanner Binaire Anti-Scripts & Anti-Exploits PDF (Defense-in-Depth DROP).
 * - Vérifie strictement l'en-tête %PDF-1.x / %PDF-2.x et la structure %%EOF.
 * - Décode les noms PDF obfusqués en hexadécimal (#4A -> J, ex: /#4AavaScript).
 * - Inspecte aussi les flux FlateDecode compressés (zlib inflate sécurisé et borné)
 *   pour détecter les scripts dissimulés dans les objets compressés !
 * - Rejette systématiquement : /JavaScript, /JS, /OpenAction, /AA, /Launch,
 *   /SubmitForm, /ImportData, /RichMedia, /EmbeddedFile, /XFA, /GoToR, /GoToE,
 *   javascript:, <script, eval(, app.alert, this.exportDataObject.
 */
import crypto from 'node:crypto';
import zlib from 'node:zlib';

export const PRO_PDF_MAX_BYTES = 5 * 1024 * 1024; // 5 Mo max par contrat/document PDF

export interface PdfScanResult {
  safe: boolean;
  validPdfStructure: boolean;
  sha256: string;
  sizeBytes: number;
  detectedThreats: string[];
  reason?: string;
}

const DANGEROUS_PDF_PATTERNS: { code: string; regex: RegExp }[] = [
  { code: 'PDF_JAVASCRIPT_ACTION', regex: /\/javascript\b/i },
  { code: 'PDF_JS_SHORT_TAG', regex: /\/js(?:\s*\(|\s*<|\s+\d+\s+\d+\s+r\b)/i },
  { code: 'PDF_OPEN_ACTION_AUTOEXEC', regex: /\/openaction\b/i },
  { code: 'PDF_ADDITIONAL_ACTIONS_AA', regex: /\/aa\s*(?:<<|\d+\s+\d+\s+r\b)/i },
  { code: 'PDF_LAUNCH_EXTERNAL_CMD', regex: /\/launch\b/i },
  { code: 'PDF_SUBMIT_FORM_EXFIL', regex: /\/submitform\b/i },
  { code: 'PDF_IMPORT_DATA_EXFIL', regex: /\/importdata\b/i },
  { code: 'PDF_REMOTE_GOTO_EXPLOIT', regex: /\/gotor\b|\/gotoe\b/i },
  { code: 'PDF_XFA_DYNAMIC_SCRIPT', regex: /\/xfa\b/i },
  { code: 'PDF_RICHMEDIA_EMBEDDED', regex: /\/richmedia\b|\/embeddedfile\b/i },
  { code: 'PDF_URI_JAVASCRIPT_SCHEME', regex: /javascript\s*:/i },
  { code: 'PDF_HTML_SCRIPT_TAG', regex: /<\s*script\b/i },
  { code: 'PDF_ACROBAT_JS_API', regex: /\b(?:app\.alert|app\.launchURL|this\.exportDataObject|util\.printf)\b/i },
];

/**
 * Décode l'obfuscation de noms PDF `#XX` (RFC PDF 1.7 §7.3.5) afin qu'un attaquant
 * ne puisse pas contourner le scanner avec `/#4Aava#53cript`.
 */
function decodePdfHexNameObfuscation(text: string): string {
  return text.replace(/#([0-9a-fA-F]{2})/g, (_m, hex: string) => {
    const code = Number.parseInt(hex, 16);
    return code >= 0x20 && code <= 0x7e ? String.fromCharCode(code) : ' ';
  });
}

/**
 * Tente d'inspecter les petits flux compressés FlateDecode (borné à 16 flux et 256 Ko décompressés chacun
 * pour empêcher toute zip-bomb PDF !).
 */
function extractInflatedPdfStreamText(buf: Buffer): string {
  const pieces: string[] = [];
  let cursor = 0;
  let inspectedStreams = 0;
  const maxStreams = 16;
  const maxInflatedPerStream = 256 * 1024;
  const startMarker = Buffer.from('stream');
  const endMarker = Buffer.from('endstream');

  while (inspectedStreams < maxStreams) {
    const sIdx = buf.indexOf(startMarker, cursor);
    if (sIdx === -1) break;
    let dataStart = sIdx + startMarker.length;
    if (buf[dataStart] === 0x0d && buf[dataStart + 1] === 0x0a) dataStart += 2;
    else if (buf[dataStart] === 0x0a || buf[dataStart] === 0x0d) dataStart += 1;

    const eIdx = buf.indexOf(endMarker, dataStart);
    if (eIdx === -1) break;
    cursor = eIdx + endMarker.length;

    const rawSlice = buf.subarray(dataStart, Math.min(eIdx, dataStart + 128 * 1024));
    // Signature zlib typique (0x78 0x9C / 0x78 0x01 / 0x78 0xDA)
    if (rawSlice.length >= 6 && rawSlice[0] === 0x78) {
      inspectedStreams += 1;
      try {
        const inflated = zlib.inflateSync(rawSlice, { maxOutputLength: maxInflatedPerStream });
        pieces.push(inflated.toString('latin1'));
      } catch {
        // Flux binaire image/police non-zlib ou tronqué -> ignoré sans crash
      }
    }
  }

  return pieces.join('\n');
}

export function scanPdfBufferForScripts(buf: Buffer): PdfScanResult {
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

  if (!buf || buf.length < 32) {
    return {
      safe: false,
      validPdfStructure: false,
      sha256,
      sizeBytes: buf?.length ?? 0,
      detectedThreats: ['INVALID_PDF_TOO_SMALL'],
      reason: 'Fichier PDF vide ou corrompu.',
    };
  }

  if (buf.length > PRO_PDF_MAX_BYTES) {
    return {
      safe: false,
      validPdfStructure: false,
      sha256,
      sizeBytes: buf.length,
      detectedThreats: ['PDF_SIZE_LIMIT_EXCEEDED'],
      reason: 'Le document PDF dépasse la limite autorisée de 5 Mo.',
    };
  }

  const header = buf.subarray(0, 16).toString('ascii');
  if (!/^%PDF-1\.[0-7]|^%PDF-2\.0/.test(header)) {
    return {
      safe: false,
      validPdfStructure: false,
      sha256,
      sizeBytes: buf.length,
      detectedThreats: ['INVALID_PDF_MAGIC_HEADER'],
      reason: 'Signature PDF invalide : seuls les véritables fichiers PDF sont acceptés.',
    };
  }

  const tail = buf.subarray(Math.max(0, buf.length - 1024)).toString('latin1');
  if (!tail.includes('%%EOF')) {
    return {
      safe: false,
      validPdfStructure: false,
      sha256,
      sizeBytes: buf.length,
      detectedThreats: ['INVALID_PDF_MISSING_EOF'],
      reason: 'Structure PDF incomplète (marqueur %%EOF manquant).',
    };
  }

  const rawText = decodePdfHexNameObfuscation(buf.toString('latin1'));
  const inflatedText = decodePdfHexNameObfuscation(extractInflatedPdfStreamText(buf));
  const combinedCorpus = `${rawText}\n${inflatedText}`;

  const detectedThreats: string[] = [];
  for (const rule of DANGEROUS_PDF_PATTERNS) {
    if (rule.regex.test(combinedCorpus)) {
      detectedThreats.push(rule.code);
    }
  }

  if (detectedThreats.length > 0) {
    return {
      safe: false,
      validPdfStructure: true,
      sha256,
      sizeBytes: buf.length,
      detectedThreats,
      reason: `Document PDF rejeté : éléments actifs ou scripts dangereux détectés (${detectedThreats.join(', ')}).`,
    };
  }

  return {
    safe: true,
    validPdfStructure: true,
    sha256,
    sizeBytes: buf.length,
    detectedThreats: [],
  };
}
