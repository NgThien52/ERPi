import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'vn.erpi.app',
  appName: 'ERPi',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#F8FAFC',
  },
  plugins: {
    CapacitorUpdater: {
      autoUpdate: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#FFFFFF',
    },
  },
};

export default config;
