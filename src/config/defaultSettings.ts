import { AppSettings } from '../types/erpi';

export const DEFAULT_REAL_SHOP_NAME = 'Không gian làm việc mới';

export function createDefaultSettings(): AppSettings {
  return {
    pinHash: 'plain:1234',
    googleSheetsWebhookUrl: '',
    googleSheetsTwoWaySync: false,
    shopName: DEFAULT_REAL_SHOP_NAME,
    industry: '',
    shopPhone: '',
    shopAddress: '',
    githubRepo: import.meta.env.VITE_GITHUB_REPO || 'NgThien52/ERPi',
    defaultLowStockThreshold: 3,
    defaultWarrantyMonths: 6,
    defaultShippingCarrier: 'SPX',
    defaultShippingFee: 0,
    orderCodePrefix: 'DH',
    lotCodePrefix: 'LO',
    qrLabelSize: '50x30',
    qrShowHotline: true,
    qrShowWarranty: true,
  };
}
