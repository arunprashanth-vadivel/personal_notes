import type { CapacitorConfig } from '@capacitor/cli';

// Android shell (PLAN.md §7). The same React build in app/dist runs inside the Android WebView.
const config: CapacitorConfig = {
  appId: 'com.personalnotes.app',
  appName: 'Personal Notes',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
