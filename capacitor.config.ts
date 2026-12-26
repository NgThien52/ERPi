import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'vn.erpi.app',
  appName: 'ERPi',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#DCE2EA',
  },
  plugins: {
    CapacitorUpdater: {
      autoUpdate: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#E3E8EF',
    },
  },
};

export default config;
