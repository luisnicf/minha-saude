const ENCRYPTED_FORMAT = 'minha-saude-encrypted-v1';
const DEFAULT_PBKDF2_ITERATIONS = 150_000;
export const BACKUP_PBKDF2_MIN_ITERATIONS = 100_000;
export const BACKUP_PBKDF2_MAX_ITERATIONS = 1_000_000;

export interface EncryptedBackupEnvelope {
  app: 'Minha Saude';
  format: typeof ENCRYPTED_FORMAT;
  encrypted: true;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  exportedAt: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error(
      'Criptografia Web Crypto não suportada neste ambiente.'
    );
  }
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedBackupEnvelope(rawJson: string): boolean {
  try {
    const parsed = JSON.parse(rawJson) as Partial<EncryptedBackupEnvelope>;
    return (
      parsed.app === 'Minha Saude' &&
      parsed.encrypted === true &&
      parsed.format === ENCRYPTED_FORMAT &&
      typeof parsed.salt === 'string' &&
      typeof parsed.iv === 'string' &&
      typeof parsed.ciphertext === 'string'
    );
  } catch {
    return false;
  }
}

export async function encryptBackupPayload(
  plaintextJson: string,
  password: string
): Promise<string> {
  if (password.length < 6) {
    throw new Error('A senha do backup deve ter pelo menos 6 caracteres.');
  }

  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(password, salt, DEFAULT_PBKDF2_ITERATIONS);
  const encoder = new TextEncoder();
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plaintextJson)
  );

  const envelope: EncryptedBackupEnvelope = {
    app: 'Minha Saude',
    format: ENCRYPTED_FORMAT,
    encrypted: true,
    kdf: 'PBKDF2-SHA256',
    iterations: DEFAULT_PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    exportedAt: new Date().toISOString(),
  };

  return JSON.stringify(envelope, null, 2);
}

export async function decryptBackupPayload(
  rawEnvelopeJson: string,
  password: string
): Promise<string> {
  let envelope: Partial<EncryptedBackupEnvelope>;
  try {
    envelope = JSON.parse(rawEnvelopeJson) as Partial<EncryptedBackupEnvelope>;
  } catch {
    throw new Error('Arquivo de backup criptografado inválido.');
  }

  if (
    envelope.app !== 'Minha Saude' ||
    envelope.encrypted !== true ||
    envelope.format !== ENCRYPTED_FORMAT ||
    !envelope.salt ||
    !envelope.iv ||
    !envelope.ciphertext
  ) {
    throw new Error('Formato de backup criptografado incompatível.');
  }

  // Ausente: envelopes antigos usam o padrão. Presente: deve estar dentro dos
  // limites (evita travar a thread principal com valores adulterados).
  let iterations = DEFAULT_PBKDF2_ITERATIONS;
  if (envelope.iterations !== undefined && envelope.iterations !== null) {
    const candidate: unknown = envelope.iterations;
    if (
      typeof candidate !== 'number' ||
      !Number.isInteger(candidate) ||
      candidate < BACKUP_PBKDF2_MIN_ITERATIONS ||
      candidate > BACKUP_PBKDF2_MAX_ITERATIONS
    ) {
      throw new Error('Formato de backup criptografado incompatível.');
    }
    iterations = candidate;
  }

  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    const key = await deriveAesKey(password, salt, iterations);

    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error(
      'Senha incorreta ou arquivo de backup criptografado corrompido.'
    );
  }
}
