import { randomUUID, createCipheriv, createDecipheriv, scryptSync } from 'crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { dirname } from 'path';

const ALGO = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;
const KEY_LEN = 32;

export interface VaultOptions {
  filePath: string;
  /** Dev-only weak key when no OS integration */
  passphrase?: string;
}

type VaultFile = Record<string, string>;

function deriveKey(passphrase: string): Buffer {
  return scryptSync(passphrase, 'grail-bot-vault-salt', KEY_LEN);
}

function encrypt(plaintext: string, key: Buffer): string {
  const iv = Buffer.alloc(IV_LEN, 0);
  for (let i = 0; i < IV_LEN; i++) iv[i] = Math.floor(Math.random() * 256);
  const cipher = createCipheriv(ALGO, key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

function decrypt(blob: string, key: Buffer): string {
  const buf = Buffer.from(blob, 'base64');
  const iv = buf.subarray(0, IV_LEN);
  const tag = buf.subarray(IV_LEN, IV_LEN + TAG_LEN);
  const data = buf.subarray(IV_LEN + TAG_LEN);
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export class LocalSecretsVault {
  private data: VaultFile = {};
  private key: Buffer;
  private filePath: string;

  constructor(options: VaultOptions) {
    this.filePath = options.filePath;
    const pass = options.passphrase ?? process.env.GRAIL_VAULT_PASSPHRASE ?? 'grail-bot-dev-only-change-me';
    this.key = deriveKey(pass);
    this.load();
  }

  private load() {
    try {
      if (existsSync(this.filePath)) {
        this.data = JSON.parse(readFileSync(this.filePath, 'utf8')) as VaultFile;
      }
    } catch {
      this.data = {};
    }
  }

  private persist() {
    const dir = dirname(this.filePath);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
  }

  createRef(): string {
    return randomUUID();
  }

  setSecret(ref: string, plaintext: string): void {
    this.data[ref] = encrypt(plaintext, this.key);
    this.persist();
  }

  getSecret(ref: string): string | null {
    const blob = this.data[ref];
    if (!blob) return null;
    try {
      return decrypt(blob, this.key);
    } catch {
      return null;
    }
  }

  deleteSecret(ref: string): void {
    delete this.data[ref];
    this.persist();
  }

  hasSecret(ref: string): boolean {
    return Boolean(this.data[ref]);
  }
}