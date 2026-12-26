export function formatVND(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatDateVN(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTimeVN(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toDDMMYY(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  return `${dd}${mm}${yy}`;
}

export function generateBatchCode(
  productSku: string,
  supplierShortCode: string,
  existingCodes: string[],
  date: Date = new Date(),
  lotPrefix = ''
): string {
  const cleanPrefix = lotPrefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  const cleanSku = productSku.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10) || 'SP';
  const cleanSup = supplierShortCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8) || 'ERPI';
  const base = cleanPrefix
    ? `${cleanPrefix}-${cleanSku}-${cleanSup}-${toDDMMYY(date)}`
    : `${cleanSku}-${cleanSup}-${toDDMMYY(date)}`;
  if (!existingCodes.includes(base)) return base;
  let idx = 2;
  while (existingCodes.includes(`${base}-${idx}`)) {
    idx += 1;
  }
  return `${base}-${idx}`;
}

export function generateOrderCode(
  existingCodes: string[],
  date: Date = new Date(),
  orderPrefix = 'DH'
): string {
  const cleanPrefix = orderPrefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'DH';
  const prefix = `${cleanPrefix}-${toDDMMYY(date)}-`;
  let seq = 1;
  while (existingCodes.includes(`${prefix}${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  return `${prefix}${String(seq).padStart(3, '0')}`;
}

export function addMonthsISO(isoDate: string, months: number): string {
  const d = new Date(isoDate);
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface SmartPasteResult {
  name: string;
  phone: string;
  address: string;
}

/**
 * Bóc tách Tên, SĐT, Địa chỉ từ tin nhắn khách hàng gửi (Zalo, Facebook, Shopee...)
 */
export function parseSmartPaste(rawText: string): SmartPasteResult {
  const text = rawText.trim();
  if (!text) return { name: '', phone: '', address: '' };

  // 1. Tìm số điện thoại Việt Nam (03, 05, 07, 08, 09, +84...)
  const phoneRegex = /(?:\+84|84|0)(?:[\s.\-]?[35789])(?:[\s.\-]?\d){8}/g;
  const phoneMatch = text.match(phoneRegex);
  let phone = '';
  let remaining = text;

  if (phoneMatch && phoneMatch.length > 0) {
    phone = phoneMatch[0].replace(/[\s.\-]/g, '').replace(/^\+?84/, '0');
    remaining = remaining.replace(phoneMatch[0], '\n');
  }

  // Tách thành các dòng/đoạn sạch
  const segments = remaining
    .split(/[\n;|]+/)
    .map((s) =>
      s
        .replace(/^(tên|khách|người nhận|họ tên|name|sđt|sdt|đt|phone|địa chỉ|đc|dc|address)\s*[:\-]?\s*/i, '')
        .trim()
    )
    .filter((s) => s.length > 0);

  let name = '';
  let address = '';

  const addressKeywords =
    /(đường|phố|phường|xã|quận|huyện|tỉnh|tp\.?|thành phố|ngõ|hẻm|số\s+\d|chung cư|tòa|ấp|thôn|khu phố|q\.\d|p\.\d)/i;

  if (segments.length === 1) {
    // Nếu khách viết 1 dòng ngăn cách bởi dấu phẩy hoặc gạch ngang
    const parts = segments[0]
      .split(/\s*[-–,]\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      // Đoạn đầu ngắn và không chứa từ khóa địa chỉ -> Tên
      if (parts[0].length <= 35 && !addressKeywords.test(parts[0]) && !/\d{2,}/.test(parts[0])) {
        name = parts[0];
        address = parts.slice(1).join(', ');
      } else {
        address = segments[0];
      }
    } else {
      if (addressKeywords.test(segments[0])) {
        address = segments[0];
      } else {
        name = segments[0];
      }
    }
  } else if (segments.length >= 2) {
    const addrParts: string[] = [];
    for (const seg of segments) {
      if (!name && seg.length <= 35 && !addressKeywords.test(seg) && !/\d{3,}/.test(seg)) {
        name = seg;
      } else {
        addrParts.push(seg);
      }
    }
    if (!name && addrParts.length > 1) {
      name = addrParts.shift() || '';
    }
    address = addrParts.join(', ');
  }

  return {
    name: name.replace(/^[,\-\s]+|[,\-\s]+$/g, ''),
    phone,
    address: address.replace(/^[,\-\s]+|[,\-\s]+$/g, ''),
  };
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return phone;
  return `${digits.slice(0, 3)}****${digits.slice(-3)}`;
}

export async function hashPin(pin: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(`ERPi_SALT_v1:${pin}`);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `plain:${pin}`;
}
