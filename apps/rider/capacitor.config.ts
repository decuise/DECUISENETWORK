import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
    appId: 'com.decuise.rider',
    appName: 'Decuise Rider',
    webDir: 'dist',
    backgroundColor: '#ffffff',
    android: {
        allowMixedContent: false,
    },
};

export default config;
