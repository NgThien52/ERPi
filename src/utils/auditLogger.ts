import type { AuditLog } from '../types/erpi';

/**
 * Hằng số cấu hình giới hạn nhật ký kiểm toán hệ thống
 */
export const AUDIT_LOG_POLICY = {
  MAX_ENTRIES: 2000,
  EVICTION_STRATEGY: 'FIFO_OLDEST',
  EXCLUDE_DEMO_MODE: true,
} as const;

/**
 * Sắp xếp nhật ký mới nhất lên đầu và cắt bỏ các bản ghi cũ nhất
 * khi vượt quá trần lưu trữ tối đa (mặc định 2.000 dòng).
 */
export function pruneExcessAuditLogs(
  logs: AuditLog[],
  maxEntries: number = AUDIT_LOG_POLICY.MAX_ENTRIES
): AuditLog[] {
  if (!Array.isArray(logs) || logs.length === 0) return [];
  const sorted = [...logs].sort((a, b) => {
    const ta = Date.parse(a.timestamp) || 0;
    const tb = Date.parse(b.timestamp) || 0;
    return tb - ta;
  });
  return sorted.slice(0, maxEntries);
}

/**
 * Thêm một bản ghi AuditLog mới và tự động cắt tỉa cuốn chiếu theo ngưỡng 2.000 dòng.
 */
export function appendAuditLog(
  existingLogs: AuditLog[],
  newEntry: AuditLog,
  maxEntries: number = AUDIT_LOG_POLICY.MAX_ENTRIES
): AuditLog[] {
  return pruneExcessAuditLogs([newEntry, ...(existingLogs || [])], maxEntries);
}
