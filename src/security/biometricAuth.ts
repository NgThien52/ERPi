import { Capacitor } from '@capacitor/core';
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';

export interface BiometricSupportResult {
  supported: boolean;
  reason?: string;
}

export interface BiometricAuthResult {
  ok: boolean;
  credentialId?: string;
  error?: string;
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(b64url: string): ArrayBuffer {
  const pad = b64url.length % 4 === 0 ? '' : '='.repeat(4 - (b64url.length % 4));
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function checkBiometricSupport(): Promise<BiometricSupportResult> {
  if (Capacitor.isNativePlatform()) {
    try {
      const info = await BiometricAuth.checkBiometry();
      if (info.isAvailable) {
        return { supported: true };
      }
      return {
        supported: false,
        reason: info.reason || 'Thiết bị Android chưa bật hoặc không hỗ trợ cảm biến vân tay.',
      };
    } catch (err) {
      return {
        supported: false,
        reason: err instanceof Error ? err.message : 'Không thể kiểm tra cảm biến sinh trắc học.',
      };
    }
  }

  try {
    if (
      typeof window !== 'undefined' &&
      window.PublicKeyCredential &&
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
    ) {
      const available =
        await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (available) {
        return { supported: true };
      }
    }
  } catch {
    // Fall through to unsupported message
  }

  return {
    supported: false,
    reason: 'Trình duyệt/thiết bị này chưa hỗ trợ Windows Hello hoặc cảm biến vân tay.',
  };
}

export async function enrollBiometric(
  uid: string,
  accountLabel: string
): Promise<BiometricAuthResult> {
  const support = await checkBiometricSupport();
  if (!support.supported) {
    return { ok: false, error: support.reason };
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await BiometricAuth.authenticate({
        reason: 'Quét vân tay để kích hoạt mở khóa nhanh ERPi',
        cancelTitle: 'Hủy',
        allowDeviceCredential: true,
        androidTitle: 'Kích hoạt Vân tay ERPi',
        androidSubtitle: 'Xác nhận danh tính chủ sở hữu',
      });
      return { ok: true, credentialId: `android_bio_${uid || 'local'}` };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Xác thực vân tay bị hủy hoặc thất bại.',
      };
    }
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userId = new TextEncoder().encode(uid || 'erpi_local_owner');
    const rpId = window.location.hostname || 'localhost';

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'ERPi Security', id: rpId },
        user: {
          id: userId,
          name: accountLabel || 'owner@erpi.local',
          displayName: accountLabel || 'Chủ sở hữu ERPi',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      return { ok: false, error: 'Không tạo được chứng chỉ sinh trắc học.' };
    }

    return { ok: true, credentialId: bufferToBase64Url(credential.rawId) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Đăng ký vân tay/Windows Hello bị hủy.',
    };
  }
}

export async function verifyBiometric(credentialId?: string): Promise<BiometricAuthResult> {
  const support = await checkBiometricSupport();
  if (!support.supported) {
    return { ok: false, error: support.reason };
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await BiometricAuth.authenticate({
        reason: 'Quét vân tay để mở khóa hệ thống ERPi',
        cancelTitle: 'Dùng mật mã',
        allowDeviceCredential: true,
        androidTitle: 'Mở khóa ERPi',
        androidSubtitle: 'Xác thực Lớp 2 bằng vân tay',
      });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Không nhận diện được vân tay.',
      };
    }
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const rpId = window.location.hostname || 'localhost';

    const allowCredentials: PublicKeyCredentialDescriptor[] | undefined =
      credentialId && !credentialId.startsWith('android_bio_')
        ? [{ id: base64UrlToBuffer(credentialId), type: 'public-key' }]
        : undefined;

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId,
        userVerification: 'required',
        timeout: 60000,
        ...(allowCredentials ? { allowCredentials } : {}),
      },
    });

    if (!assertion) {
      return { ok: false, error: 'Xác thực sinh trắc học thất bại.' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Xác thực vân tay/Windows Hello thất bại.',
    };
  }
}
