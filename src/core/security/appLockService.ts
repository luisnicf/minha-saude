import { Capacitor } from '@capacitor/core';
import { db } from '../database/connection';
import { nowIso } from '../../shared/utils/id';

const PIN_HASH_KEY = 'security_pin_hash';
const PIN_SALT_KEY = 'security_pin_salt';
const BIOMETRIC_ENABLED_KEY = 'security_biometric_enabled';
const AUTO_LOCK_SECONDS_KEY = 'security_auto_lock_seconds';

export interface AppLockSettings {
  hasPin: boolean;
  biometricEnabled: boolean;
  autoLockSeconds: number;
}

async function getSetting(key: string): Promise<string | null> {
  const rows = await db.query<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?;',
    [key]
  );
  return rows[0]?.value ?? null;
}

async function setSetting(key: string, value: string): Promise<void> {
  await db.run(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
    [key, value, nowIso()]
  );
}

async function deleteSetting(key: string): Promise<void> {
  await db.run('DELETE FROM app_settings WHERE key = ?;', [key]);
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPin(pin: string, salt: string): Promise<string> {
  const payload = `${salt}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoder = new TextEncoder();
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(payload));
    return Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, '0')
    ).join('');
  }

  let h1 = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    h1 ^= payload.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0');
}

export function isValidSixDigitPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export const appLockService = {
  async getSettings(): Promise<AppLockSettings> {
    const [hash, bioRaw, autoLockRaw] = await Promise.all([
      getSetting(PIN_HASH_KEY),
      getSetting(BIOMETRIC_ENABLED_KEY),
      getSetting(AUTO_LOCK_SECONDS_KEY),
    ]);

    const parsedSeconds = Number(autoLockRaw);
    const autoLockSeconds =
      Number.isFinite(parsedSeconds) && parsedSeconds >= 0 ? parsedSeconds : 0;

    return {
      hasPin: Boolean(hash),
      biometricEnabled: bioRaw === '1',
      autoLockSeconds,
    };
  },

  async setPin(pin: string): Promise<void> {
    if (!isValidSixDigitPin(pin)) {
      throw new Error('O PIN deve conter exatamente 6 dígitos numéricos.');
    }
    const salt = generateSalt();
    const digest = await hashPin(pin, salt);
    await Promise.all([
      setSetting(PIN_SALT_KEY, salt),
      setSetting(PIN_HASH_KEY, digest),
    ]);
  },

  async verifyPin(pin: string): Promise<boolean> {
    if (!isValidSixDigitPin(pin)) return false;
    const [storedHash, storedSalt] = await Promise.all([
      getSetting(PIN_HASH_KEY),
      getSetting(PIN_SALT_KEY),
    ]);
    if (!storedHash || !storedSalt) return false;
    const candidate = await hashPin(pin, storedSalt);
    return candidate === storedHash;
  },

  async clearPin(): Promise<void> {
    await Promise.all([
      deleteSetting(PIN_HASH_KEY),
      deleteSetting(PIN_SALT_KEY),
      setSetting(BIOMETRIC_ENABLED_KEY, '0'),
    ]);
  },

  async setBiometricEnabled(enabled: boolean): Promise<void> {
    await setSetting(BIOMETRIC_ENABLED_KEY, enabled ? '1' : '0');
  },

  async setAutoLockSeconds(seconds: number): Promise<void> {
    const safe = Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : 0;
    await setSetting(AUTO_LOCK_SECONDS_KEY, String(safe));
  },

  isBiometricPlatformSupported(): boolean {
    if (Capacitor.isNativePlatform()) return true;
    return (
      typeof window !== 'undefined' &&
      typeof PublicKeyCredential !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      Boolean(navigator.credentials)
    );
  },

  async authenticateBiometric(): Promise<boolean> {
    if (!this.isBiometricPlatformSupported()) return false;

    if (Capacitor.isNativePlatform()) {
      // Sem plugin nativo adicional declarado no projeto, o fluxo nativo
      // retorna falso para permitir o desbloqueio por PIN sem quebrar o app.
      return false;
    }

    try {
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          timeout: 30000,
          userVerification: 'required',
        },
      });
      return Boolean(assertion);
    } catch {
      return false;
    }
  },
};