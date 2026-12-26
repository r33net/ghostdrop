// Proof of work for write requests. It keeps the page free of third-party
// captcha scripts: the browser spends a moment of CPU time, a bot that wants
// to fill the server with junk spends that moment for every single request.
//
// The server hands out a signed challenge; we look for a nonce so that
// SHA-256(challenge + ":" + nonce) starts with `bits` zero bits.

import { sha256 } from './vendor/noble.js';

const enc = new TextEncoder();

function leadingZeroBits(hash) {
  let bits = 0;
  for (const byte of hash) {
    if (byte === 0) {
      bits += 8;
      continue;
    }
    return bits + Math.clz32(byte) - 24;
  }
  return bits;
}

export function verify(challenge, nonce, bits) {
  return leadingZeroBits(sha256(enc.encode(`${challenge}:${nonce}`))) >= bits;
}

// The server sets the difficulty, so guard against a missing or absurd value:
// above this a solution would take far too long. An honest server sends 16.
export const MAX_POW_BITS = 28;

/** Finds a nonce. Works in slices so the page stays responsive. */
export async function solve(challenge, bits) {
  if (!Number.isInteger(bits) || bits < 0 || bits > MAX_POW_BITS) {
    throw new Error(`the server asked for an impossible proof of work (${bits})`);
  }
  if (bits === 0) return '0';
  let nonce = 0;
  for (;;) {
    const until = nonce + 5000;
    for (; nonce < until; nonce++) {
      if (verify(challenge, nonce, bits)) return String(nonce);
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}
