import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.subhanmammadli.murakebe',
  appName: 'murakebe',
  webDir: '../web/dist',
  backgroundColor: '#090E17',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: true,
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#090E17',
      overlaysWebView: false,
    },
  },
};

export default config;
