import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';

import { TokenError, verifyLogtoAccessToken } from '../src/logtoToken.js';

const issuer = 'https://tenant.logto.app/oidc';
const audience = 'https://api.studybuddy.app';
let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  const pair = await generateKeyPair('ES384');
  privateKey = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES384' };
  jwks = createLocalJWKSet({ keys: [jwk] });
});

function token(claims: Record<string, unknown> = {}, opts: { iss?: string; aud?: string; exp?: string | number; iat?: number } = {}) {
  const jwt = new SignJWT({ scope: '', ...claims })
    .setProtectedHeader({ alg: 'ES384', kid: 'k1' })
    .setSubject((claims.sub as string) ?? 'user123')
    .setIssuer(opts.iss ?? issuer)
    .setAudience(opts.aud ?? audience)
    .setExpirationTime(opts.exp ?? '1h');
  if (opts.iat !== undefined) jwt.setIssuedAt(opts.iat);
  else jwt.setIssuedAt();
  return jwt.sign(privateKey);
}

describe('verifyLogtoAccessToken', () => {
  it('accepts a valid access token and returns its subject', async () => {
    const res = await verifyLogtoAccessToken(await token(), { issuer, audience, jwks });
    expect(res.sub).toBe('user123');
  });
  it('rejects the wrong audience (e.g. an ID token)', async () => {
    await expect(verifyLogtoAccessToken(await token({}, { aud: 'some-client-id' }), { issuer, audience, jwks })).rejects.toBeInstanceOf(
      TokenError,
    );
  });
  it('rejects the wrong issuer', async () => {
    await expect(
      verifyLogtoAccessToken(await token({}, { iss: 'https://evil.example/oidc' }), { issuer, audience, jwks }),
    ).rejects.toBeInstanceOf(TokenError);
  });
  it('rejects expired tokens and tokens older than 1 hour', async () => {
    const now = Math.floor(Date.now() / 1000);
    await expect(
      verifyLogtoAccessToken(await token({}, { iat: now - 7200, exp: now - 3600 }), { issuer, audience, jwks }),
    ).rejects.toBeInstanceOf(TokenError);
    await expect(
      verifyLogtoAccessToken(await token({}, { iat: now - 7200, exp: '2h' }), { issuer, audience, jwks }),
    ).rejects.toBeInstanceOf(TokenError);
  });
  it('rejects a token signed by another key', async () => {
    const other = await generateKeyPair('ES384');
    const forged = await new SignJWT({})
      .setProtectedHeader({ alg: 'ES384', kid: 'k1' })
      .setSubject('user123')
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(other.privateKey);
    await expect(verifyLogtoAccessToken(forged, { issuer, audience, jwks })).rejects.toBeInstanceOf(TokenError);
  });
  it('rejects garbage and odd subjects', async () => {
    await expect(verifyLogtoAccessToken(undefined, { issuer, audience, jwks })).rejects.toBeInstanceOf(TokenError);
    await expect(verifyLogtoAccessToken('not.a.jwt.at.all', { issuer, audience, jwks })).rejects.toBeInstanceOf(TokenError);
    await expect(
      verifyLogtoAccessToken(await token({ sub: '../users/admin' }), { issuer, audience, jwks }),
    ).rejects.toBeInstanceOf(TokenError);
  });
});
