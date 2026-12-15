import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { SCRYPT_PARAMS } from "@tycoon/shared";

// Passwords are stored only as a hash. Format: scrypt$N$r$p$salt$key (base64).
// scrypt is in node:crypto, so the api needs no native module. See docs/constants.md §3.

type ScryptOptions = { N: number; r: number; p: number; maxmem: number };

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
) => Promise<Buffer>;

const PREFIX = "scrypt";

function derive(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return scrypt(password.normalize("NFKC"), salt, SCRYPT_PARAMS.keyLen, options);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SCRYPT_PARAMS.saltBytes);
  const key = await derive(password, salt, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: SCRYPT_PARAMS.maxmem,
  });
  return [
    PREFIX,
    SCRYPT_PARAMS.N,
    SCRYPT_PARAMS.r,
    SCRYPT_PARAMS.p,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
}

function parse(stored: string): { N: number; r: number; p: number; salt: Buffer; key: Buffer } | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== PREFIX) return null;

  const [, nRaw, rRaw, pRaw, saltRaw, keyRaw] = parts;
  const N = Number(nRaw);
  const r = Number(rRaw);
  const p = Number(pRaw);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return null;

  const salt = Buffer.from(saltRaw ?? "", "base64");
  const key = Buffer.from(keyRaw ?? "", "base64");
  if (salt.length === 0 || key.length !== SCRYPT_PARAMS.keyLen) return null;

  return { N, r, p, salt, key };
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const parsed = parse(stored);
  if (!parsed) return false;

  let actual: Buffer;
  try {
    actual = await derive(password, parsed.salt, {
      N: parsed.N,
      r: parsed.r,
      p: parsed.p,
      // maxmem must hold 128*N*r bytes with some room.
      maxmem: Math.max(SCRYPT_PARAMS.maxmem, 256 * parsed.N * parsed.r),
    });
  } catch {
    return false;
  }
  return actual.length === parsed.key.length && timingSafeEqual(actual, parsed.key);
}

// True when the stored hash uses a weaker setting than the current one, so the
// login can write a fresh hash. See SECURITY_BUGS_REPORT.md M2.
export function needsRehash(stored: string | null): boolean {
  if (!stored) return false;
  const parsed = parse(stored);
  if (!parsed) return false;
  return parsed.N < SCRYPT_PARAMS.N || parsed.r < SCRYPT_PARAMS.r;
}
