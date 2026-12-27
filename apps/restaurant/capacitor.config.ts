import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
    appId: 'com.decuise.partner',
    appName: 'Decuise Partner',
    webDir: 'dist',
    backgroundColor: '#ffffff',
    server: {
        hostname: 'partner.decuise.in',
        androidScheme: 'https',
    },
    android: {
        allowMixedContent: false,
    },
};

export default config;
