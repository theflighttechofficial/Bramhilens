import type { CapacitorConfig } from '@capacitor/cli'

// The app runs fully on-device; no server is needed. Build with `npm run build` first.
const config: CapacitorConfig = {
  appId: 'org.theflighttech.brahmilens',
  appName: 'BrahmiLens',
  webDir: 'dist-native',
  backgroundColor: '#ece4d6',
  android: { allowMixedContent: true },
  server: { androidScheme: 'https' },
  plugins: {
    // Edge-to-edge on Android 15+: expose the system bar sizes to CSS as --safe-area-inset-*.
    SystemBars: { insetsHandling: 'css', style: 'DEFAULT' },
  },
}

export default config
