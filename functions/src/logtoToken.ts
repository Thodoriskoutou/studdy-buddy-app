import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

/**
 * Verifies a Logto access token for our API resource (security plan):
 * signature against Logto's JWKS, issuer, audience = our resource, expiry,
 * and no older than 1 hour. ID tokens are refused (they carry no API audience).
 */

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function jwksFor(issuer: string) {
  let jwks = jwksCache.get(issuer);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`${issuer}/jwks`), { cooldownDuration: 30_000, cacheMaxAge: 10 * 60_000 });
    jwksCache.set(issuer, jwks);
  }
  return jwks;
}

export class TokenError extends Error {}

export type VerifiedLogtoToken = { sub: string; payload: JWTPayload };

/** Firebase uids are at most 128 characters; Logto ids are short alphanumerics. */
const SUB_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export async function verifyLogtoAccessToken(
  token: unknown,
  opts: { issuer: string; audience: string; jwks?: Parameters<typeof jwtVerify>[1] },
): Promise<VerifiedLogtoToken> {
  if (typeof token !== 'string' || token.length < 20 || token.length > 8192) throw new TokenError('Malformed token');
  try {
    const { payload } = await jwtVerify(token, (opts.jwks ?? jwksFor(opts.issuer)) as never, {
      issuer: opts.issuer,
      audience: opts.audience,
      algorithms: ['ES384', 'ES256', 'RS256'],
      maxTokenAge: '1h',
      requiredClaims: ['sub', 'exp', 'iat'],
    });
    const sub = payload.sub ?? '';
    if (!SUB_PATTERN.test(sub)) throw new TokenError('Unexpected subject');
    return { sub, payload };
  } catch (e) {
    if (e instanceof TokenError) throw e;
    throw new TokenError('Token verification failed');
  }
}
