/**
 * Moteur avancé de détection matérielle & télémétrie d'appareils DROP.
 * Combine :
 *  1) User-Agent Client Hints High-Entropy API (modèle Android exact, Windows 11 vs 10, architecture CPU)
 *  2) Géométrie écran + DevicePixelRatio + WebGL GPU pour identifier précisément les générations iPhone / iPad
 *  3) WebGL UNMASKED_RENDERER_WEBGL (GPU NVIDIA/AMD/Intel/Apple) + cœurs CPU + RAM + PWA
 *  4) Zéro invention de modèle (ne fabrique jamais "iPhone 15" ou "MacBook" sur un PC Windows ou iPhone 13)
 */

export interface DetectedDeviceProfile {
  deviceFingerprint: string;
  deviceLabel: string;
  deviceType: 'MOBILE' | 'TABLET' | 'DESKTOP';
  deviceBrand: string;
  deviceModel: string;
  osName: string;
  osVersion: string;
  browserName: string;
  browserVersion: string;
  gpuRenderer: string | null;
  cpuCores: number | null;
  memoryGb: number | null;
  screenResolution: string;
  architecture: string | null;
  isPwa: boolean;
  timezone: string;
  language: string;
  connectionType: string | null;
}

interface NavigatorUADataBrand {
  brand: string;
  version: string;
}

interface NavigatorUADataValues {
  model?: string;
  platform?: string;
  platformVersion?: string;
  architecture?: string;
  bitness?: string;
  fullVersionList?: NavigatorUADataBrand[];
  mobile?: boolean;
}

interface NavigatorWithHints extends Navigator {
  userAgentData?: {
    mobile?: boolean;
    platform?: string;
    brands?: NavigatorUADataBrand[];
    getHighEntropyValues?: (hints: string[]) => Promise<NavigatorUADataValues>;
  };
  deviceMemory?: number;
  connection?: {
    effectiveType?: string;
    type?: string;
  };
}

const DEVICE_FP_STORAGE_KEY = 'drop_device_fingerprint_v1';

export function getOrCreateDeviceFingerprint(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_FP_STORAGE_KEY);
    if (existing && existing.length >= 12) return existing;
    const bytes = new Uint8Array(12);
    if (window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const created = `drp-dev-${hex}`;
    window.localStorage.setItem(DEVICE_FP_STORAGE_KEY, created);
    return created;
  } catch {
    return `drp-dev-ephemeral-${Date.now().toString(36)}`;
  }
}

export function cleanWebGlRendererString(raw: string): string {
  const trimmed = raw.trim();
  // Nettoie proprement "ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Laptop GPU (0x000025A2) Direct3D11 vs_5_0 ps_5_0, D3D11)"
  if (/^ANGLE\s*\(/i.test(trimmed)) {
    const inner = trimmed.replace(/^ANGLE\s*\(/i, '').replace(/\)\s*$/, '');
    const parts = inner.split(',').map((s) => s.trim());
    const gpuPart = parts.length >= 2 ? parts[1] : parts[0];
    return gpuPart
      .replace(/\s*\(0x[0-9a-fA-F]+\)?/g, '')
      .replace(/\s+Direct3D\d+.*$/i, '')
      .replace(/\s+OpenGL.*$/i, '')
      .replace(/\s+Vulkan.*$/i, '')
      .replace(/\s+vs_\d+_\d+.*$/i, '')
      .trim()
      .slice(0, 90);
  }
  return trimmed.slice(0, 90);
}

function detectWebGlRenderer(): string | null {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGLRenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return null;
    const raw = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
    if (typeof raw === 'string' && raw.trim().length > 0) {
      return cleanWebGlRendererString(raw);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Identifie fidèlement la famille d'iPhone via les dimensions logiques CSS et le ratio de pixels.
 * iPhone 13 simple = 390×844 @3x (distinct de l'iPhone 15/15 Pro en 393×852 @3x).
 */
export function inferIphoneModelFromGeometry(
  screenWidth: number,
  screenHeight: number,
  dpr: number
): string {
  const shortSide = Math.min(screenWidth, screenHeight);
  const longSide = Math.max(screenWidth, screenHeight);
  const roundedDpr = Math.round(dpr);

  if (shortSide === 390 && longSide === 844 && roundedDpr === 3) {
    return 'iPhone 13 / 12 / 14';
  }
  if (shortSide === 393 && longSide === 852 && roundedDpr === 3) {
    return 'iPhone 15 / 14 Pro / 16';
  }
  if (shortSide === 402 && longSide === 874 && roundedDpr === 3) {
    return 'iPhone 16 Pro';
  }
  if (shortSide === 440 && longSide === 956 && roundedDpr === 3) {
    return 'iPhone 16 Pro Max';
  }
  if (shortSide === 430 && longSide === 932 && roundedDpr === 3) {
    return 'iPhone 15 Plus / 15 Pro Max / 14 Pro Max';
  }
  if (shortSide === 428 && longSide === 926 && roundedDpr === 3) {
    return 'iPhone 13 Pro Max / 12 Pro Max / 14 Plus';
  }
  if (shortSide === 375 && longSide === 812 && roundedDpr === 3) {
    return 'iPhone 13 mini / 12 mini / XS / 11 Pro';
  }
  if (shortSide === 414 && longSide === 896 && roundedDpr === 3) {
    return 'iPhone 11 Pro Max / XS Max';
  }
  if (shortSide === 414 && longSide === 896 && roundedDpr === 2) {
    return 'iPhone 11 / XR';
  }
  if (shortSide === 375 && longSide === 667 && roundedDpr === 2) {
    return 'iPhone SE / 8 / 7';
  }
  return `iPhone (${shortSide}×${longSide} @${roundedDpr}x)`;
}

export function parseBrowserFromUa(
  ua: string,
  fullVersionList?: NavigatorUADataBrand[]
): { name: string; version: string } {
  if (Array.isArray(fullVersionList) && fullVersionList.length > 0) {
    const preferred = [
      'Brave',
      'Microsoft Edge',
      'Opera',
      'Samsung Internet',
      'Google Chrome',
      'Chromium',
    ];
    for (const label of preferred) {
      const found = fullVersionList.find((b) =>
        b.brand.toLowerCase().includes(label.toLowerCase())
      );
      if (found) {
        const cleanName =
          found.brand === 'Microsoft Edge'
            ? 'Edge'
            : found.brand === 'Google Chrome'
              ? 'Chrome'
              : found.brand;
        return { name: cleanName, version: found.version.split('.')[0] || found.version };
      }
    }
  }

  const rules: [string, RegExp][] = [
    ['Edge', /Edg(?:A|iOS)?\/(\d+(?:\.\d+)?)/],
    ['Opera', /(?:OPR|Opera)\/(\d+(?:\.\d+)?)/],
    ['Samsung Internet', /SamsungBrowser\/(\d+(?:\.\d+)?)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+(?:\.\d+)?)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+(?:\.\d+)?)/],
    ['Safari', /Version\/(\d+(?:\.\d+)?).*Safari/],
  ];

  for (const [name, regex] of rules) {
    const m = ua.match(regex);
    if (m) return { name, version: m[1].split('.')[0] || m[1] };
  }
  if (/Safari/i.test(ua) && !/Chrome|Chromium/i.test(ua)) {
    return { name: 'Safari', version: '' };
  }
  return { name: 'Navigateur Web', version: '' };
}

export interface RawEnvironmentSignals {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  screenWidth: number;
  screenHeight: number;
  devicePixelRatio: number;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  gpuRenderer?: string | null;
  uaHints?: NavigatorUADataValues | null;
  isPwa: boolean;
  timezone: string;
  language: string;
  connectionType?: string | null;
  deviceFingerprint: string;
}

/**
 * Fonction pure et testable de résolution matérielle avancée (iPhone 13, PC Windows 11 GPU NVIDIA, Android OEM, macOS...).
 */
export function resolveAdvancedDeviceProfile(
  signals: RawEnvironmentSignals
): DetectedDeviceProfile {
  const ua = signals.userAgent || '';
  const hints = signals.uaHints || undefined;
  const gpu = signals.gpuRenderer || null;
  const dpr = signals.devicePixelRatio || 1;
  const screenResolution = `${signals.screenWidth}×${signals.screenHeight} @${Number(
    dpr.toFixed(2)
  )}x`;

  const browser = parseBrowserFromUa(ua, hints?.fullVersionList);
  const archRaw = hints?.architecture
    ? `${hints.architecture}${hints.bitness ? ` (${hints.bitness}-bit)` : ''}`
    : /WOW64|Win64|x64|x86_64|amd64/i.test(ua)
      ? 'x86_64'
      : /arm64|aarch64/i.test(ua)
        ? 'arm64'
        : null;

  const isIpad =
    /iPad/i.test(ua) ||
    (/Macintosh/i.test(ua) && signals.maxTouchPoints > 1);
  const isIphone = /iPhone/i.test(ua);
  const isAndroid = /Android/i.test(ua) || hints?.platform === 'Android';
  const isWindows = /Windows/i.test(ua) || hints?.platform === 'Windows';
  const isMac = !isIpad && (/Macintosh|Mac OS X/i.test(ua) || hints?.platform === 'macOS');
  const isLinux = !isAndroid && (/Linux/i.test(ua) || hints?.platform === 'Linux');

  let deviceType: 'MOBILE' | 'TABLET' | 'DESKTOP' = 'DESKTOP';
  let deviceBrand = 'Ordinateur';
  let deviceModel = 'Poste Web';
  let osName = 'Système inconnu';
  let osVersion = '';

  if (isIphone) {
    deviceType = 'MOBILE';
    deviceBrand = 'Apple';
    osName = 'iOS';
    const iosMatch = ua.match(/OS (\d+[_\d]*)/i);
    osVersion = iosMatch ? iosMatch[1].replace(/_/g, '.') : '';
    deviceModel = inferIphoneModelFromGeometry(
      signals.screenWidth,
      signals.screenHeight,
      dpr
    );
  } else if (isIpad) {
    deviceType = 'TABLET';
    deviceBrand = 'Apple';
    osName = 'iPadOS';
    const iosMatch = ua.match(/OS (\d+[_\d]*)/i);
    osVersion = iosMatch ? iosMatch[1].replace(/_/g, '.') : '';
    deviceModel = `iPad (${signals.screenWidth}×${signals.screenHeight})`;
  } else if (isAndroid) {
    const isTablet = !/Mobile/i.test(ua) && hints?.mobile === false;
    deviceType = isTablet ? 'TABLET' : 'MOBILE';
    osName = 'Android';
    const andMatch = ua.match(/Android\s+(\d+(?:\.\d+)?)/i);
    osVersion = hints?.platformVersion?.split('.')[0] || (andMatch ? andMatch[1] : '');
    const uaModelMatch = ua.match(/Android [^;]+;\s*([^;)]+?)(?:\s+Build\/|\))/i);
    const rawModel = (hints?.model || uaModelMatch?.[1] || '').trim();
    if (rawModel && rawModel !== 'K') {
      deviceModel = rawModel;
      if (/^SM-/i.test(rawModel) || /Samsung/i.test(rawModel)) deviceBrand = 'Samsung';
      else if (/Pixel/i.test(rawModel)) deviceBrand = 'Google';
      else if (/Redmi|Xiaomi|POCO|Mi\s/i.test(rawModel)) deviceBrand = 'Xiaomi';
      else if (/TECNO|Infinix|itel/i.test(rawModel)) deviceBrand = rawModel.split(/\s+/)[0];
      else deviceBrand = 'Android';
    } else {
      deviceBrand = 'Android';
      deviceModel = isTablet ? 'Tablette Android' : 'Smartphone Android';
    }
  } else if (isWindows) {
    deviceType = 'DESKTOP';
    osName = 'Windows';
    // Chromium UA-CH : platformVersion >= 13.0.0 correspond à Windows 11, 1–12 à Windows 10
    const majorPlatformVer = hints?.platformVersion
      ? Number.parseInt(hints.platformVersion.split('.')[0], 10)
      : Number.NaN;
    if (Number.isFinite(majorPlatformVer) && majorPlatformVer >= 13) {
      osVersion = '11';
    } else if (Number.isFinite(majorPlatformVer) && majorPlatformVer >= 1) {
      osVersion = '10';
    } else if (/Windows NT 10\.0/i.test(ua)) {
      osVersion = '10/11';
    } else {
      osVersion = '';
    }
    const isLaptopGpu = Boolean(
      gpu && /(Laptop|Mobile|Max-Q|Iris|Radeon\(TM\) Graphics|RTX \d+ Laptop)/i.test(gpu)
    );
    deviceBrand = 'PC Windows';
    deviceModel = isLaptopGpu
      ? `PC Portable Windows ${osVersion || ''}`.trim()
      : `PC Windows ${osVersion || ''}`.trim();
  } else if (isMac) {
    deviceType = 'DESKTOP';
    deviceBrand = 'Apple';
    osName = 'macOS';
    const macMatch = ua.match(/Mac OS X (\d+[_\d]*)/i);
    osVersion = hints?.platformVersion || (macMatch ? macMatch[1].replace(/_/g, '.') : '');
    const isAppleSilicon = Boolean(
      (gpu && /Apple M\d|Apple GPU/i.test(gpu)) || archRaw?.toLowerCase().includes('arm')
    );
    deviceModel = isAppleSilicon ? 'Mac Apple Silicon' : 'Mac Intel';
  } else if (isLinux) {
    deviceType = 'DESKTOP';
    deviceBrand = 'Linux';
    osName = 'Linux';
    deviceModel = 'Poste Linux';
  }

  const gpuShort = gpu
    ? gpu
        .replace(/^NVIDIA\s+GeForce\s+/i, 'NVIDIA ')
        .replace(/\s+Laptop GPU/i, ' Laptop')
        .slice(0, 42)
    : null;

  const clientContext = signals.isPwa ? 'App PWA DROP' : `${browser.name}${browser.version ? ` ${browser.version}` : ''}`;
  const deviceLabel =
    deviceType === 'DESKTOP' && gpuShort && !/SwiftShader|Microsoft Basic/i.test(gpuShort)
      ? `${deviceModel} • ${gpuShort}`
      : `${deviceModel} (${clientContext})`;

  return {
    deviceFingerprint: signals.deviceFingerprint,
    deviceLabel,
    deviceType,
    deviceBrand,
    deviceModel,
    osName,
    osVersion,
    browserName: browser.name,
    browserVersion: browser.version,
    gpuRenderer: gpu,
    cpuCores:
      typeof signals.hardwareConcurrency === 'number' && signals.hardwareConcurrency > 0
        ? signals.hardwareConcurrency
        : null,
    memoryGb:
      typeof signals.deviceMemory === 'number' && signals.deviceMemory > 0
        ? signals.deviceMemory
        : null,
    screenResolution,
    architecture: archRaw,
    isPwa: signals.isPwa,
    timezone: signals.timezone,
    language: signals.language,
    connectionType: signals.connectionType ?? null,
  };
}

export async function collectCurrentDeviceProfile(): Promise<DetectedDeviceProfile> {
  const nav = window.navigator as NavigatorWithHints;
  let uaHints: NavigatorUADataValues | null = null;

  if (nav.userAgentData?.getHighEntropyValues) {
    try {
      uaHints = await nav.userAgentData.getHighEntropyValues([
        'model',
        'platform',
        'platformVersion',
        'architecture',
        'bitness',
        'fullVersionList',
        'mobile',
      ]);
    } catch {
      uaHints = {
        platform: nav.userAgentData.platform,
        mobile: nav.userAgentData.mobile,
      };
    }
  }

  const isPwa = Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
      (nav as unknown as { standalone?: boolean }).standalone === true
  );

  const timezone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Libreville';
    } catch {
      return 'Africa/Libreville';
    }
  })();

  return resolveAdvancedDeviceProfile({
    userAgent: nav.userAgent || '',
    platform: nav.platform || '',
    maxTouchPoints: nav.maxTouchPoints || 0,
    screenWidth: window.screen?.width || window.innerWidth || 0,
    screenHeight: window.screen?.height || window.innerHeight || 0,
    devicePixelRatio: window.devicePixelRatio || 1,
    hardwareConcurrency: nav.hardwareConcurrency,
    deviceMemory: nav.deviceMemory,
    gpuRenderer: detectWebGlRenderer(),
    uaHints,
    isPwa,
    timezone,
    language: nav.language || 'fr-FR',
    connectionType: nav.connection?.effectiveType || nav.connection?.type || null,
    deviceFingerprint: getOrCreateDeviceFingerprint(),
  });
}

export async function reportCurrentDeviceTelemetry(accessToken: string): Promise<void> {
  if (!accessToken) return;
  try {
    const profile = await collectCurrentDeviceProfile();
    await fetch('/api/auth/device-heartbeat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(profile),
    });
  } catch {
    // Non-bloquant
  }
}
