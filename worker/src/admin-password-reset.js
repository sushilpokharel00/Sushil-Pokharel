const otpSpace = 1_000_000;
const randomRange = 0x1_0000_0000;
const unbiasedLimit = Math.floor(randomRange / otpSpace) * otpSpace;

export function generateAdminOtp() {
  const randomValues = new Uint32Array(1);
  do {
    crypto.getRandomValues(randomValues);
  } while (randomValues[0] >= unbiasedLimit);
  return String(randomValues[0] % otpSpace).padStart(6, '0');
}

export async function hashAdminOtp(userId, otp, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const digest = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${userId}:${otp}`),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function constantTimeStringEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

export function isRecentMfaSession(sessionCreatedAt, factorCreatedAt, now = Date.now()) {
  const sessionTime = Date.parse(sessionCreatedAt);
  const factorTime = Date.parse(factorCreatedAt);
  const sessionAge = now - sessionTime;
  return Number.isFinite(sessionTime)
    && Number.isFinite(factorTime)
    && sessionTime >= factorTime
    && sessionAge >= 0
    && sessionAge <= 15 * 60 * 1000;
}
