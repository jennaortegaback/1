/**
 * Client-side AES-256-GCM encrypted backup utility using the native Web Crypto API.
 * Uses PBKDF2-SHA256 (250,000 iterations) with a random 16-byte salt and random 12-byte IV.
 * Zero external dependencies — works offline in HTTPS, localhost, and modern browsers.
 */

export const ENCRYPTED_BACKUP_FORMAT = 'expenseapp-encrypted-backup';
export const ENCRYPTED_BACKUP_VERSION = 1;
export const MIN_BACKUP_PASSPHRASE_LEN = 6;
export const DEFAULT_PBKDF2_ITERATIONS = 250000;
export const MAX_DECRYPT_ITERATIONS = 500000;
export const MIN_DECRYPT_ITERATIONS = 10000;

export interface EncryptedBackupEnvelope {
  format: typeof ENCRYPTED_BACKUP_FORMAT;
  version: number;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  salt: string;
  iv: string;
  ciphertext: string;
  exportedAt: string;
}

export interface EncryptedEnvelopeInspection {
  iterations: number;
  warning: string | null;
  blockedReason: string | null;
}

export function isWebCryptoAvailable(): boolean {
  return Boolean(
    typeof globalThis !== 'undefined' &&
      globalThis.crypto &&
      globalThis.crypto.subtle &&
      typeof globalThis.crypto.getRandomValues === 'function'
  );
}

export function isEncryptedBackupEnvelope(obj: unknown): obj is EncryptedBackupEnvelope {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const rec = obj as Record<string, unknown>;
  return (
    rec.format === ENCRYPTED_BACKUP_FORMAT &&
    typeof rec.salt === 'string' &&
    typeof rec.iv === 'string' &&
    typeof rec.ciphertext === 'string'
  );
}

/**
 * Inspects an encrypted envelope's PBKDF2 iteration count before decryption.
 * Caps decrypt iterations at 500,000 (blocks larger values to prevent DoS/freezes)
 * and warns on any non-250,000 iteration value.
 */
export function inspectEncryptedEnvelope(
  envelope: EncryptedBackupEnvelope
): EncryptedEnvelopeInspection {
  const raw = Number(envelope.iterations);
  if (!Number.isFinite(raw) || raw <= 0) {
    return {
      iterations: DEFAULT_PBKDF2_ITERATIONS,
      warning: `Backup header has a missing or invalid PBKDF2 iteration count; defaulting to ${DEFAULT_PBKDF2_ITERATIONS.toLocaleString('en-IN')}.`,
      blockedReason: null,
    };
  }

  const iterations = Math.floor(raw);
  if (iterations > MAX_DECRYPT_ITERATIONS) {
    return {
      iterations,
      warning: null,
      blockedReason: `Refused to decrypt: this file requests ${iterations.toLocaleString('en-IN')} PBKDF2 iterations, which exceeds the ${MAX_DECRYPT_ITERATIONS.toLocaleString('en-IN')} safety cap.`,
    };
  }

  if (iterations < MIN_DECRYPT_ITERATIONS) {
    return {
      iterations,
      warning: `Warning: this backup uses only ${iterations.toLocaleString('en-IN')} PBKDF2 iterations (standard is ${DEFAULT_PBKDF2_ITERATIONS.toLocaleString('en-IN')}). Re-export with a fresh encrypted backup after importing.`,
      blockedReason: null,
    };
  }

  if (iterations !== DEFAULT_PBKDF2_ITERATIONS) {
    const dir =
      iterations < DEFAULT_PBKDF2_ITERATIONS
        ? 'lower than the standard 250,000 (weaker key stretching)'
        : 'higher than the standard 250,000 (decryption may take slightly longer)';
    return {
      iterations,
      warning: `Non-standard PBKDF2 iteration count: ${iterations.toLocaleString('en-IN')} — ${dir}.`,
      blockedReason: null,
    };
  }

  return {
    iterations,
    warning: null,
    blockedReason: null,
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  usage: 'encrypt' | 'decrypt'
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    [usage]
  );
}

export async function encryptBackupJson(
  plainJson: string,
  passphrase: string
): Promise<EncryptedBackupEnvelope> {
  if (!isWebCryptoAvailable()) {
    throw new Error(
      'Web Crypto (AES-GCM) is unavailable in this insecure browser context. Use HTTPS, localhost, or a modern browser.'
    );
  }
  if (!passphrase || passphrase.length < MIN_BACKUP_PASSPHRASE_LEN) {
    throw new Error(`Passphrase must be at least ${MIN_BACKUP_PASSPHRASE_LEN} characters long.`);
  }

  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, DEFAULT_PBKDF2_ITERATIONS, 'encrypt');
  const encoded = new TextEncoder().encode(plainJson);
  const encryptedBuf = await globalThis.crypto.subtle.encrypt(
    {name: 'AES-GCM', iv: iv as BufferSource},
    key,
    encoded
  );

  return {
    format: ENCRYPTED_BACKUP_FORMAT,
    version: ENCRYPTED_BACKUP_VERSION,
    kdf: 'PBKDF2-SHA256',
    iterations: DEFAULT_PBKDF2_ITERATIONS,
    cipher: 'AES-256-GCM',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
    exportedAt: new Date().toISOString(),
  };
}

export async function decryptBackupEnvelope(
  envelope: EncryptedBackupEnvelope,
  passphrase: string
): Promise<string> {
  if (!isWebCryptoAvailable()) {
    throw new Error(
      'Web Crypto (AES-GCM) is unavailable in this browser context. Open over HTTPS or localhost to decrypt.'
    );
  }
  if (!passphrase) {
    throw new Error('Enter the backup passphrase.');
  }

  const inspection = inspectEncryptedEnvelope(envelope);
  if (inspection.blockedReason) {
    throw new Error(inspection.blockedReason);
  }

  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    const key = await deriveAesKey(passphrase, salt, inspection.iterations, 'decrypt');
    const decryptedBuf = await globalThis.crypto.subtle.decrypt(
      {name: 'AES-GCM', iv: iv as BufferSource},
      key,
      ciphertext as BufferSource
    );
    return new TextDecoder().decode(decryptedBuf);
  } catch {
    throw new Error('Incorrect passphrase or corrupted encrypted backup file.');
  }
}
