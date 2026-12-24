
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
    appId: 'com.decuise.customer',
    appName: 'Decuise',
    webDir: 'dist',
    backgroundColor: '#ffffff',
    server: {
        hostname: 'decuise.in',
        androidScheme: 'https',
    },
    android: {
        allowMixedContent: false,
    },
};

export default config;
