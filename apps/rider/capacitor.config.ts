import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
    appId: 'com.decuise.rider',
    appName: 'Decuise Rider',
    webDir: 'dist',
    backgroundColor: '#FCFBF9',
    server: {
        hostname: 'rider.decuise.in',
        androidScheme: 'https',
    },
    android: {
        allowMixedContent: false,
    },
};

export default config;
