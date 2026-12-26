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
    // Capacitor 9 SystemBars handles edge-to-edge (targetSdk 35+): the WebView
    // fills the screen and receives --safe-area-inset-* CSS variables, so the
    // header, bottom nav, sheets and page padding stay clear of the status and
    // navigation bars / display cutout instead of relying on the removed
    // legacy StatusBar overlay flag.
    SystemBars: {
      style: 'DARK',
      hidden: false,
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
