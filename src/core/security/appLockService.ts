import { Capacitor } from '@capacitor/core';
import {
  BiometricAuthError,
  BiometryType,
  NativeBiometric,
} from '@capgo/capacitor-native-biometric';
import { db, type TransactionClient } from '../database/connection';
import { nowIso } from '../../shared/utils/id';

export const SECURITY_SETTING_KEYS = [
  'security_pin_hash',
  'security_pin_salt',
  'security_biometric_enabled',
  'security_auto_lock_seconds',
  'security_pin_failed_attempts',
  'security_pin_locked_until',
] as const;

const PIN_HASH_KEY = 'security_pin_hash';
const PIN_SALT_KEY = 'security_pin_salt';
const BIOMETRIC_ENABLED_KEY = 'security_biometric_enabled';
const AUTO_LOCK_SECONDS_KEY = 'security_auto_lock_seconds';
const FAILED_ATTEMPTS_KEY = 'security_pin_failed_attempts';
const LOCKED_UNTIL_KEY = 'security_pin_locked_until';

const PBKDF2_ITERATIONS = 100_000;
// Limites aceitos para credenciais armazenadas: o valor legítimo atual é 100.000.
// O teto impede negação de serviço por valores adulterados; o piso impede
// credenciais enfraquecidas.
export const PBKDF2_MIN_ITERATIONS = 100_000;
export const PBKDF2_MAX_ITERATIONS = 1_000_000;
const PBKDF2_PREFIX = 'pbkdf2$';
const MAX_LOCKOUT_SECONDS = 300;

let monotonicLockoutUntilMs = 0;

function getMonotonicNowMs(): number {
  return typeof performance !== 'undefined' &&
    typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export interface AppLockSettings {
  hasPin: boolean;
  biometricEnabled: boolean;
  autoLockSeconds: number;
}

export interface BiometricAvailability {
  available: boolean;
  biometryType: BiometryType;
  reason: string | null;
}

export interface BiometricAuthResult {
  success: boolean;
  message?: string;
}

export interface PinVerifyResult {
  ok: boolean;
  lockoutSeconds?: number;
  remainingAttempts?: number;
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

async function setSettingTx(
  tx: TransactionClient,
  key: string,
  value: string
): Promise<void> {
  await tx.run(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
    [key, value, nowIso()]
  );
}

async function getSettingTx(
  tx: TransactionClient,
  key: string
): Promise<string | null> {
  const rows = await tx.query<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?;',
    [key]
  );
  return rows[0]?.value ?? null;
}

async function deleteSettingTx(tx: TransactionClient, key: string): Promise<void> {
  await tx.run('DELETE FROM app_settings WHERE key = ?;', [key]);
}

export function isValidPbkdf2Iterations(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= PBKDF2_MIN_ITERATIONS &&
    value <= PBKDF2_MAX_ITERATIONS
  );
}

/**
 * Interpreta `pbkdf2$<iterações>$<hex>` validando rigorosamente os parâmetros.
 * Retorna null para formato inválido ou iterações fora dos limites.
 */
export function parseStoredPbkdf2Hash(
  stored: string
): { iterations: number; digest: string } | null {
  const parts = stored.split('$');
  if (parts.length !== 3 || `${parts[0]}$` !== PBKDF2_PREFIX) return null;
  if (!/^\d+$/.test(parts[1])) return null;
  const iterations = Number(parts[1]);
  if (!isValidPbkdf2Iterations(iterations)) return null;
  if (!/^[0-9a-f]{64}$/.test(parts[2])) return null;
  return { iterations, digest: parts[2] };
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

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function legacyHashPin(pin: string, salt: string): Promise<string> {
  const payload = `${salt}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoder = new TextEncoder();
    const digest = await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(payload)
    );
    return bytesToHex(new Uint8Array(digest));
  }

  let h1 = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    h1 ^= payload.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0');
}

export async function derivePbkdf2Hash(
  pin: string,
  salt: string,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  if (!isValidPbkdf2Iterations(iterations)) {
    throw new Error('Parâmetros de derivação da senha inválidos.');
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error(
      'Web Crypto API indisponível neste contexto. Utilize HTTPS ou o aplicativo Android para proteger a senha.'
    );
  }

  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return `${PBKDF2_PREFIX}${iterations}$${bytesToHex(new Uint8Array(derivedBits))}`;
}

export function computeLockoutDurationSeconds(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  if (failedAttempts < 8) return 30;
  if (failedAttempts < 10) return 60;
  return 300;
}

export function isValidSixDigitPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

/**
 * Gera os registros de app_settings para um novo PIN (hash PBKDF2-SHA256 + salt)
 * sem gravar no banco — usado exclusivamente na substituição atômica de recuperação
 * por backup verificado (nunca sobre dados bloqueados preservados).
 */
export async function createRecoveryPinSettingsRows(
  newPin: string,
  timestampIso: string
): Promise<{ key: string; value: string; updated_at: string }[]> {
  if (!isValidSixDigitPin(newPin)) {
    throw new Error('A nova senha deve conter exatamente 6 dígitos numéricos.');
  }
  const salt = generateSalt();
  const digest = await derivePbkdf2Hash(newPin, salt);
  return [
    { key: PIN_SALT_KEY, value: salt, updated_at: timestampIso },
    { key: PIN_HASH_KEY, value: digest, updated_at: timestampIso },
    { key: BIOMETRIC_ENABLED_KEY, value: '0', updated_at: timestampIso },
    { key: AUTO_LOCK_SECONDS_KEY, value: '0', updated_at: timestampIso },
  ];
}

function mapAvailabilityError(errorCode?: BiometricAuthError): string {
  switch (errorCode) {
    case BiometricAuthError.BIOMETRICS_NOT_ENROLLED:
      return 'Nenhuma biometria cadastrada neste aparelho. Cadastre uma digital ou rosto nas configurações do sistema.';
    case BiometricAuthError.BIOMETRICS_UNAVAILABLE:
      return 'Este aparelho não possui sensor biométrico disponível.';
    case BiometricAuthError.PASSCODE_NOT_SET:
      return 'Configure um bloqueio de tela no sistema para habilitar a biometria.';
    case BiometricAuthError.USER_LOCKOUT:
    case BiometricAuthError.USER_TEMPORARY_LOCKOUT:
      return 'Biometria temporariamente bloqueada pelo sistema. Use sua senha de 6 dígitos.';
    default:
      return 'Autenticação biométrica indisponível neste dispositivo.';
  }
}

function extractErrorCode(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;
  const candidate = (error as { code?: unknown }).code;
  if (typeof candidate === 'number') return candidate;
  if (typeof candidate === 'string' && /^\d+$/.test(candidate)) {
    return Number(candidate);
  }
  return null;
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

  async getRemainingLockoutSeconds(): Promise<number> {
    const monoRemainingMs = monotonicLockoutUntilMs - getMonotonicNowMs();
    const monoSeconds =
      monoRemainingMs > 0 ? Math.ceil(monoRemainingMs / 1000) : 0;

    const lockedUntilRaw = await getSetting(LOCKED_UNTIL_KEY);
    let wallSeconds = 0;
    if (lockedUntilRaw) {
      const lockedUntilMs = Number(lockedUntilRaw);
      if (Number.isFinite(lockedUntilMs)) {
        const remainingMs = lockedUntilMs - Date.now();
        if (remainingMs > 0) {
          wallSeconds = Math.min(
            MAX_LOCKOUT_SECONDS,
            Math.ceil(remainingMs / 1000)
          );
        }
      }
    }

    return Math.max(monoSeconds, wallSeconds);
  },

  async resetFailedAttempts(): Promise<void> {
    monotonicLockoutUntilMs = 0;
    await db.transaction(async (tx) => {
      await deleteSettingTx(tx, FAILED_ATTEMPTS_KEY);
      await deleteSettingTx(tx, LOCKED_UNTIL_KEY);
    });
  },

  async setPin(pin: string, currentPin?: string): Promise<void> {
    if (!isValidSixDigitPin(pin)) {
      throw new Error('A senha deve conter exatamente 6 dígitos numéricos.');
    }

    const existingHash = await getSetting(PIN_HASH_KEY);
    if (existingHash) {
      if (!currentPin) {
        throw new Error('Informe a senha atual para definir uma nova senha.');
      }
      const check = await this.verifyPinDetailed(currentPin);
      if (!check.ok) {
        if (check.lockoutSeconds) {
          throw new Error(
            `Muitas tentativas incorretas. Aguarde ${check.lockoutSeconds}s para tentar novamente.`
          );
        }
        throw new Error('A senha atual informada está incorreta.');
      }
    }

    const salt = generateSalt();
    const digest = await derivePbkdf2Hash(pin, salt);
    // Atômico: salt e hash são gravados juntos ou nenhum dos dois (rollback).
    await db.transaction(async (tx) => {
      if ((await getSettingTx(tx, PIN_HASH_KEY)) !== existingHash) {
        throw new Error(
          'As configurações de segurança mudaram em outra aba. Recarregue e tente novamente.'
        );
      }
      await setSettingTx(tx, PIN_SALT_KEY, salt);
      await setSettingTx(tx, PIN_HASH_KEY, digest);
      await deleteSettingTx(tx, FAILED_ATTEMPTS_KEY);
      await deleteSettingTx(tx, LOCKED_UNTIL_KEY);
    });
    monotonicLockoutUntilMs = 0;
  },

  async verifyPinDetailed(pin: string): Promise<PinVerifyResult> {
    if (!isValidSixDigitPin(pin)) {
      return { ok: false };
    }

    let result: PinVerifyResult = { ok: false };
    let nextLockoutUntilMs = 0;
    await db.transaction(async (tx) => {
      const monoRemainingMs =
        monotonicLockoutUntilMs - getMonotonicNowMs();
      const lockedUntilRaw = await getSettingTx(tx, LOCKED_UNTIL_KEY);
      const lockedUntilMs = Number(lockedUntilRaw);
      const wallRemainingMs = Number.isFinite(lockedUntilMs)
        ? lockedUntilMs - Date.now()
        : 0;
      const remainingLockout = Math.max(
        monoRemainingMs > 0 ? Math.ceil(monoRemainingMs / 1000) : 0,
        wallRemainingMs > 0
          ? Math.min(MAX_LOCKOUT_SECONDS, Math.ceil(wallRemainingMs / 1000))
          : 0
      );
      if (remainingLockout > 0) {
        result = { ok: false, lockoutSeconds: remainingLockout };
        return;
      }

      const storedHash = await getSettingTx(tx, PIN_HASH_KEY);
      const storedSalt = await getSettingTx(tx, PIN_SALT_KEY);
      if (!storedHash || !storedSalt) return;

      let matched: boolean;
      let shouldUpgradeToPbkdf2 = false;
      if (storedHash.startsWith(PBKDF2_PREFIX)) {
        const parsed = parseStoredPbkdf2Hash(storedHash);
        if (!parsed) return;
        const candidate = await derivePbkdf2Hash(
          pin,
          storedSalt,
          parsed.iterations
        );
        matched = constantTimeEquals(candidate, storedHash);
      } else {
        const candidate = await legacyHashPin(pin, storedSalt);
        matched = constantTimeEquals(candidate, storedHash);
        shouldUpgradeToPbkdf2 = matched;
      }

      if (matched) {
        if (shouldUpgradeToPbkdf2) {
          await setSettingTx(
            tx,
            PIN_HASH_KEY,
            await derivePbkdf2Hash(pin, storedSalt)
          );
        }
        await deleteSettingTx(tx, FAILED_ATTEMPTS_KEY);
        await deleteSettingTx(tx, LOCKED_UNTIL_KEY);
        result = { ok: true };
        return;
      }

      const failedAttempts =
        (Number(await getSettingTx(tx, FAILED_ATTEMPTS_KEY)) || 0) + 1;
      await setSettingTx(tx, FAILED_ATTEMPTS_KEY, String(failedAttempts));

      const lockoutDuration = computeLockoutDurationSeconds(failedAttempts);
      if (lockoutDuration > 0) {
        nextLockoutUntilMs =
          getMonotonicNowMs() + lockoutDuration * 1000;
        await setSettingTx(
          tx,
          LOCKED_UNTIL_KEY,
          String(Date.now() + lockoutDuration * 1000)
        );
        result = { ok: false, lockoutSeconds: lockoutDuration };
        return;
      }
      result = {
        ok: false,
        remainingAttempts: Math.max(0, 5 - failedAttempts),
      };
    });
    monotonicLockoutUntilMs = result.ok ? 0 : nextLockoutUntilMs;
    return result;
  },

  async verifyPin(pin: string): Promise<boolean> {
    const res = await this.verifyPinDetailed(pin);
    return res.ok;
  },

  async clearPin(currentPin?: string): Promise<void> {
    const existingHash = await getSetting(PIN_HASH_KEY);
    if (existingHash) {
      if (!currentPin) {
        throw new Error('Informe a senha atual para desativar o bloqueio.');
      }
      const check = await this.verifyPinDetailed(currentPin);
      if (!check.ok) {
        if (check.lockoutSeconds) {
          throw new Error(
            `Muitas tentativas incorretas. Aguarde ${check.lockoutSeconds}s para tentar novamente.`
          );
        }
        throw new Error('A senha atual informada está incorreta.');
      }
    }

    // Atômico: nunca permanece hash sem salt (ou salt sem hash).
    await db.transaction(async (tx) => {
      if ((await getSettingTx(tx, PIN_HASH_KEY)) !== existingHash) {
        throw new Error(
          'As configurações de segurança mudaram em outra aba. Recarregue e tente novamente.'
        );
      }
      await deleteSettingTx(tx, PIN_HASH_KEY);
      await deleteSettingTx(tx, PIN_SALT_KEY);
      await setSettingTx(tx, BIOMETRIC_ENABLED_KEY, '0');
      await deleteSettingTx(tx, FAILED_ATTEMPTS_KEY);
      await deleteSettingTx(tx, LOCKED_UNTIL_KEY);
    });
    monotonicLockoutUntilMs = 0;
  },

  async setBiometricEnabled(enabled: boolean): Promise<void> {
    if (enabled) {
      const availability = await this.checkBiometricAvailability();
      if (!availability.available) {
        throw new Error(
          availability.reason ?? 'Biometria não disponível neste dispositivo.'
        );
      }
    }
    await setSetting(BIOMETRIC_ENABLED_KEY, enabled ? '1' : '0');
  },

  async setAutoLockSeconds(seconds: number): Promise<void> {
    const safe =
      Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : 0;
    await setSetting(AUTO_LOCK_SECONDS_KEY, String(safe));
  },

  async checkBiometricAvailability(): Promise<BiometricAvailability> {
    if (!Capacitor.isNativePlatform()) {
      return {
        available: false,
        biometryType: BiometryType.NONE,
        reason:
          'Desbloqueio biométrico nativo disponível apenas no aplicativo Android.',
      };
    }

    try {
      const res = await NativeBiometric.isAvailable({ useFallback: false });
      if (res.isAvailable) {
        return {
          available: true,
          biometryType: res.biometryType,
          reason: null,
        };
      }
      return {
        available: false,
        biometryType: res.biometryType ?? BiometryType.NONE,
        reason: mapAvailabilityError(res.errorCode),
      };
    } catch (error) {
      console.error('Erro ao verificar disponibilidade de biometria:', error);
      return {
        available: false,
        biometryType: BiometryType.NONE,
        reason: 'Não foi possível verificar a biometria neste aparelho.',
      };
    }
  },

  async authenticateBiometric(): Promise<BiometricAuthResult> {
    const availability = await this.checkBiometricAvailability();
    if (!availability.available) {
      return {
        success: false,
        message:
          availability.reason ??
          'Biometria indisponível neste momento. Use a senha de 6 dígitos.',
      };
    }

    try {
      await NativeBiometric.verifyIdentity({
        title: 'Desbloquear Minha Saúde',
        subtitle: 'Confirme sua identidade',
        description: 'Use sua biometria para acessar seus registros locais.',
        negativeButtonText: 'Usar senha',
        maxAttempts: 3,
      });
      await this.resetFailedAttempts();
      return { success: true };
    } catch (error) {
      const code = extractErrorCode(error);
      if (
        code === BiometricAuthError.USER_CANCEL ||
        code === BiometricAuthError.USER_FALLBACK ||
        code === BiometricAuthError.SYSTEM_CANCEL
      ) {
        return {
          success: false,
          message: 'Autenticação cancelada. Use sua senha de 6 dígitos.',
        };
      }
      if (
        code === BiometricAuthError.USER_LOCKOUT ||
        code === BiometricAuthError.USER_TEMPORARY_LOCKOUT
      ) {
        return {
          success: false,
          message:
            'Biometria bloqueada temporariamente pelo sistema. Use sua senha de 6 dígitos.',
        };
      }
      return {
        success: false,
        message:
          'Não foi possível confirmar a biometria. Use a senha de 6 dígitos.',
      };
    }
  },
};
