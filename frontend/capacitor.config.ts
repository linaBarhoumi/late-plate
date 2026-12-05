import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lateplate.app',
  appName: 'Late Plate',
  webDir: 'www',
  server: {
    androidScheme: 'http',
    cleartext: true
  },
  plugins: {
    SocialLogin: {
      providers: {
        google: true,
        apple: false,
        facebook: false,
        twitter: false,
        telegram: false,
        linkedin: false,
        tiktok: false,
      },
      logLevel: 1,
    },
  }
};

export default config;
