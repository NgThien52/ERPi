/**
 * Web Crypto API helper for salted SHA-256 passcode hashing.
 */

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashPasscodeWithSalt(salt: string, passcode: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${passcode}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function verifyPasscodeWithSalt(
  salt: string,
  passcode: string,
  expectedHash: string
): Promise<boolean> {
  if (!salt || !expectedHash) return false;
  const actual = await hashPasscodeWithSalt(salt, passcode);
  return actual === expectedHash;
}
