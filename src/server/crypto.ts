import type { SessionSecret } from "./brands";

const encoder = new TextEncoder();
const keys = new Map<string, Promise<CryptoKey>>();

function signingKey(secret: SessionSecret): Promise<CryptoKey> {
  let key = keys.get(secret);
  if (!key) {
    key = crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    keys.set(secret, key);
  }
  return key;
}

export async function hmac({
  secret,
  message,
}: {
  secret: SessionSecret;
  message: string;
}): Promise<Uint8Array> {
  const key = await signingKey(secret);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  for (const [i, byte] of a.entries()) diff |= byte ^ (b[i] ?? 0);
  return diff === 0;
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const PIN_CIPHER_INFO = encoder.encode("pin-cipher");
const IV_BYTES = 12;
const CIPHER_FORMAT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function toBase64Url(bytes: Uint8Array): string {
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const padded = text
    .replaceAll("-", "+")
    .replaceAll("_", "/")
    .padEnd(Math.ceil(text.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

async function pinCipherKey(secret: SessionSecret): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: PIN_CIPHER_INFO },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Encrypts a PIN with AES-GCM. Returns base64url `iv.ciphertext`. */
export async function encryptPin({
  secret,
  pin,
}: {
  secret: SessionSecret;
  pin: string;
}): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await pinCipherKey(secret),
    encoder.encode(pin),
  );
  return `${toBase64Url(iv)}.${toBase64Url(new Uint8Array(sealed))}`;
}

/** Decrypts the output of `encryptPin`. Throws on a malformed or tampered value. */
export async function decryptPin({
  secret,
  cipher,
}: {
  secret: SessionSecret;
  cipher: string;
}): Promise<string> {
  if (!CIPHER_FORMAT.test(cipher)) throw new Error("The stored PIN cipher is malformed");
  const [iv = "", sealed = ""] = cipher.split(".");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64Url(iv) },
    await pinCipherKey(secret),
    fromBase64Url(sealed),
  );
  return new TextDecoder().decode(plain);
}
