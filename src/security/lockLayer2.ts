import { generateSaltHex, hashPasscodeWithSalt, verifyPasscodeWithSalt } from './cryptoHelper';

export type PasscodeMode = 'PIN_4' | 'DECOY_4_TO_9' | 'ALPHANUMERIC';

export interface SecurityConfig {
  biometricEnabled: boolean;
  biometricCredentialId: string;
  passcodeMode: PasscodeMode;
  passcodeSalt: string;
  passcodeHash: string;
  isDefaultPin: boolean;
  autoLockMinutes: number; // 1, 5, 15, 30, 0 = disabled
  failedAttempts: number;
  lockoutUntil: number;
}

export const DEFAULT_PIN_4 = '1234';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30_000;

export function getSecurityStorageKey(uid?: string | null): string {
  return `erpi_sec_${uid || 'local'}`;
}

export function createDefaultSecurityConfig(autoLockMinutes = 5): SecurityConfig {
  return {
    biometricEnabled: false,
    biometricCredentialId: '',
    passcodeMode: 'PIN_4',
    passcodeSalt: '',
    passcodeHash: '',
    isDefaultPin: true,
    autoLockMinutes,
    failedAttempts: 0,
    lockoutUntil: 0,
  };
}

export function loadSecurityConfigLocal(uid?: string | null): SecurityConfig {
  const key = getSecurityStorageKey(uid);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SecurityConfig>;
      return {
        ...createDefaultSecurityConfig(),
        ...parsed,
      };
    }
  } catch {
    // Ignore parse errors
  }
  const initial = createDefaultSecurityConfig();
  saveSecurityConfigLocal(uid, initial);
  return initial;
}

export function saveSecurityConfigLocal(uid: string | null | undefined, config: SecurityConfig): void {
  try {
    localStorage.setItem(getSecurityStorageKey(uid), JSON.stringify(config));
  } catch {
    // Ignore quota errors
  }
}

export function validatePasscodeForMode(
  mode: PasscodeMode,
  passcode: string
): { valid: boolean; error?: string } {
  if (mode === 'PIN_4') {
    if (!/^\d{4}$/.test(passcode)) {
      return { valid: false, error: 'Chế độ PIN 4 số yêu cầu đúng 4 chữ số (0–9).' };
    }
    return { valid: true };
  }

  if (mode === 'DECOY_4_TO_9') {
    if (!/^\d{4,9}$/.test(passcode)) {
      return {
        valid: false,
        error: 'Mật mã đánh lừa chỉ gồm chữ số và phải có độ dài từ 4 đến 9 ký tự.',
      };
    }
    return { valid: true };
  }

  // ALPHANUMERIC
  if (passcode.length < 4 || passcode.length > 32) {
    return {
      valid: false,
      error: 'Mật khẩu hỗn hợp phải có độ dài từ 4 đến 32 ký tự.',
    };
  }
  return { valid: true };
}

export async function createUpdatedPasscodeConfig(
  current: SecurityConfig,
  mode: PasscodeMode,
  newPasscode: string
): Promise<SecurityConfig> {
  const salt = generateSaltHex(16);
  const hash = await hashPasscodeWithSalt(salt, newPasscode);
  return {
    ...current,
    passcodeMode: mode,
    passcodeSalt: salt,
    passcodeHash: hash,
    isDefaultPin: false,
    failedAttempts: 0,
    lockoutUntil: 0,
  };
}

export async function verifyLayer2Passcode(
  config: SecurityConfig,
  input: string
): Promise<{
  ok: boolean;
  nextConfig: SecurityConfig;
  lockedRemainingSec?: number;
}> {
  const now = Date.now();
  if (config.lockoutUntil && config.lockoutUntil > now) {
    return {
      ok: false,
      nextConfig: config,
      lockedRemainingSec: Math.ceil((config.lockoutUntil - now) / 1000),
    };
  }

  let matched = false;
  if (config.isDefaultPin && !config.passcodeHash) {
    matched = input === DEFAULT_PIN_4;
  } else {
    matched = await verifyPasscodeWithSalt(config.passcodeSalt, input, config.passcodeHash);
  }

  if (matched) {
    return {
      ok: true,
      nextConfig: {
        ...config,
        failedAttempts: 0,
        lockoutUntil: 0,
      },
    };
  }

  const nextAttempts = (config.failedAttempts || 0) + 1;
  const shouldLockout = nextAttempts >= MAX_FAILED_ATTEMPTS;
  const nextLockoutUntil = shouldLockout ? now + LOCKOUT_DURATION_MS : 0;

  return {
    ok: false,
    nextConfig: {
      ...config,
      failedAttempts: shouldLockout ? 0 : nextAttempts,
      lockoutUntil: nextLockoutUntil,
    },
    lockedRemainingSec: shouldLockout ? Math.ceil(LOCKOUT_DURATION_MS / 1000) : undefined,
  };
}
