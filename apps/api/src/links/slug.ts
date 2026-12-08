import { randomInt } from "node:crypto";

// Lowercase letters and digits without look-alikes (no 0, o, 1, l, i).
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function randomSlug(length = 7): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ALPHABET[randomInt(ALPHABET.length)];
  }
  return out;
}
