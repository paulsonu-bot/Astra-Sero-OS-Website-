const PIN_STORAGE_KEY = 'astra_sero_pin_lock_v3';

export interface PinLockConfig {
  enabled: boolean;
  salt: string;
  hash: string;
  updatedAt: number;
}

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const input = `${salt}:astra-sero-v3:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Pure JS FNV-1a fallback for non-secure test contexts
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function generatePinSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
}

export function loadPinLockConfig(): PinLockConfig | null {
  try {
    const raw = localStorage.getItem(PIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PinLockConfig>;
    if (
      parsed &&
      parsed.enabled === true &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string' &&
      parsed.hash.length >= 16
    ) {
      return {
        enabled: true,
        salt: parsed.salt,
        hash: parsed.hash,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function enablePinLock(pin: string): Promise<PinLockConfig> {
  if (!isValidFourDigitPin(pin)) {
    throw new Error('PIN must be exactly 4 digits.');
  }
  const salt = generatePinSalt();
  const hash = await hashPinWithSalt(pin, salt);
  const config: PinLockConfig = {
    enabled: true,
    salt,
    hash,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore quota error
  }
  return config;
}

export function disablePinLock(): void {
  try {
    localStorage.removeItem(PIN_STORAGE_KEY);
  } catch {
    // ignore storage error
  }
}

export async function verifyPinAgainstConfig(
  pin: string,
  config: PinLockConfig | null,
): Promise<boolean> {
  if (!config || !config.enabled || !isValidFourDigitPin(pin)) return false;
  const candidate = await hashPinWithSalt(pin, config.salt);
  if (candidate.length !== config.hash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ config.hash.charCodeAt(i);
  }
  return diff === 0;
}
