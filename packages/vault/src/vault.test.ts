import { join } from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';
import { describe, expect, it } from 'vitest';
import { LocalSecretsVault } from './index';

describe('LocalSecretsVault', () => {
  it('roundtrips secrets on disk', () => {
    const filePath = join(tmpdir(), `grail-vault-test-${randomUUID()}.json`);
    const vault = new LocalSecretsVault({ filePath, passphrase: 'test-pass-phrase' });
    const ref = vault.createRef();
    vault.setSecret(ref, 'super-secret');
    expect(vault.getSecret(ref)).toBe('super-secret');

    const reloaded = new LocalSecretsVault({ filePath, passphrase: 'test-pass-phrase' });
    expect(reloaded.getSecret(ref)).toBe('super-secret');
    reloaded.deleteSecret(ref);
    expect(reloaded.getSecret(ref)).toBeNull();
  });

  it('fails decrypt with wrong passphrase', () => {
    const filePath = join(tmpdir(), `grail-vault-test-${randomUUID()}.json`);
    const vault = new LocalSecretsVault({ filePath, passphrase: 'alpha' });
    const ref = vault.createRef();
    vault.setSecret(ref, 'data');

    const other = new LocalSecretsVault({ filePath, passphrase: 'beta' });
    expect(other.getSecret(ref)).toBeNull();
  });
});