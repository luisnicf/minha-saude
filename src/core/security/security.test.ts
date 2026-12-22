import { describe, expect, it } from 'vitest';
import {
  PBKDF2_MIN_ITERATIONS,
  computeLockoutDurationSeconds,
  derivePbkdf2Hash,
  isValidSixDigitPin,
} from './appLockService';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  isEncryptedBackupEnvelope,
} from './backupCrypto';

describe('appLockService crypto & lockout', () => {
  it('valida PIN numérico de exatamente 6 dígitos', () => {
    expect(isValidSixDigitPin('123456')).toBe(true);
    expect(isValidSixDigitPin('000000')).toBe(true);
    expect(isValidSixDigitPin('12345')).toBe(false);
    expect(isValidSixDigitPin('1234567')).toBe(false);
    expect(isValidSixDigitPin('12a456')).toBe(false);
  });

  it('deriva hash PBKDF2-SHA256 determinístico com prefixo e sensível ao salt', async () => {
    const h1 = await derivePbkdf2Hash(
      '482910',
      'salt-alpha',
      PBKDF2_MIN_ITERATIONS
    );
    const h2 = await derivePbkdf2Hash(
      '482910',
      'salt-alpha',
      PBKDF2_MIN_ITERATIONS
    );
    const h3 = await derivePbkdf2Hash(
      '482910',
      'salt-beta',
      PBKDF2_MIN_ITERATIONS
    );
    const h4 = await derivePbkdf2Hash(
      '482911',
      'salt-alpha',
      PBKDF2_MIN_ITERATIONS
    );

    expect(h1.startsWith(`pbkdf2$${PBKDF2_MIN_ITERATIONS}$`)).toBe(true);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).not.toBe(h4);
  });

  it('rejeita iterações PBKDF2 abaixo do mínimo de segurança', async () => {
    await expect(
      derivePbkdf2Hash('482910', 'salt-alpha', PBKDF2_MIN_ITERATIONS - 1)
    ).rejects.toThrow('Parâmetros de derivação da senha inválidos.');
  });

  it('aplica curva progressiva de bloqueio após 5 tentativas falhas', () => {
    expect(computeLockoutDurationSeconds(0)).toBe(0);
    expect(computeLockoutDurationSeconds(4)).toBe(0);
    expect(computeLockoutDurationSeconds(5)).toBe(30);
    expect(computeLockoutDurationSeconds(7)).toBe(30);
    expect(computeLockoutDurationSeconds(8)).toBe(60);
    expect(computeLockoutDurationSeconds(10)).toBe(300);
  });
});

describe('backupCrypto AES-GCM 256-bit', () => {
  it('criptografa e descriptografa backup JSON preservando integridade', async () => {
    const original = JSON.stringify({
      app: 'Minha Saude',
      schemaVersion: 2,
      tables: { profiles: [{ id: 'p1', name: 'Teste Saúde' }] },
    });

    const encrypted = await encryptBackupPayload(original, 'senha-forte-123');
    expect(isEncryptedBackupEnvelope(encrypted)).toBe(true);
    expect(isEncryptedBackupEnvelope(original)).toBe(false);
    expect(encrypted).not.toContain('Teste Saúde');

    const decrypted = await decryptBackupPayload(encrypted, 'senha-forte-123');
    expect(decrypted).toBe(original);
  });

  it('rejeita senha incorreta na descriptografia', async () => {
    const encrypted = await encryptBackupPayload('{"ok":true}', 'segredo123');
    await expect(
      decryptBackupPayload(encrypted, 'senha-errada')
    ).rejects.toThrow(/Senha incorreta/i);
  });

  it('rejeita senha com menos de 6 caracteres ao criptografar', async () => {
    await expect(encryptBackupPayload('{}', '12345')).rejects.toThrow(
      /pelo menos 6 caracteres/i
    );
  });
});
