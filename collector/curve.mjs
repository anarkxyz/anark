// Works out a coin's bonding curve address from its mint, the same way Solana does.
// The stream sometimes sends a wrong curve address, so we never rely on it.
import { createHash } from 'node:crypto';

export const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const ABC = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const P = 2n ** 255n - 19n;
const mod = (a) => ((a % P) + P) % P;
function pow(b, e) { let r = 1n; for (b = mod(b); e; e >>= 1n) { if (e & 1n) r = (r * b) % P; b = (b * b) % P; } return r; }
const D = mod(-121665n * pow(121666n, P - 2n));

export function decode58(s) {
  let n = 0n;
  for (const c of s) { const i = ABC.indexOf(c); if (i < 0) throw new Error(`bad base58: ${s}`); n = n * 58n + BigInt(i); }
  return Buffer.from(n.toString(16).padStart(64, '0'), 'hex');
}
export function encode58(buf) {
  let n = BigInt('0x' + buf.toString('hex')), s = '';
  while (n) { s = ABC[Number(n % 58n)] + s; n /= 58n; }
  for (const b of buf) { if (b) break; s = '1' + s; }
  return s;
}

// True when the 32 bytes are a real ed25519 point. Program addresses must not be.
function onCurve(buf) {
  const le = Buffer.from(buf).reverse();
  le[0] &= 0x7f;
  const y = BigInt('0x' + le.toString('hex')), y2 = mod(y * y);
  const x2 = mod((y2 - 1n) * pow(D * y2 + 1n, P - 2n));
  return x2 === 0n || pow(x2, (P - 1n) / 2n) === 1n;
}

export function curveOf(mint) {
  for (let bump = 255; bump >= 0; bump--) {
    const h = createHash('sha256')
      .update('bonding-curve').update(decode58(mint)).update(Buffer.from([bump]))
      .update(decode58(PUMP)).update('ProgramDerivedAddress').digest();
    if (!onCurve(h)) return encode58(h);
  }
  throw new Error('no address');
}
