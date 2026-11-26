import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.w3stech.HillsRiding',
  appName: 'Hills Riding',
  webDir: 'dist',
  backgroundColor: '#1a3a2a',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#1a3a2a',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: true,
      backgroundColor: '#1a3a2a',
      showSpinner: false,
    },
    // Capacitor's built-in inset handling pads the WebView's parent by the
    // status-bar height on Android 15, which is what painted the strip above
    // the game. MainActivity owns insets instead and forwards them to JS.
    SystemBars: {
      style: 'DARK',
      hidden: true,
      insetsHandling: 'disable',
    },
  },
};

export default config;
