import { ApiClient, DecuiseFirebaseService } from '@decuise/api-client';

export const ENV = {
  apiBaseUrl: import.meta.env.DEV ? '' : (import.meta.env.VITE_API_BASE_URL || 'https://api.decuise.in'),
  wsBaseUrl: import.meta.env.VITE_WS_BASE_URL || 'wss://api.decuise.in',
  firebase: {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  },
};

export const firebaseService = new DecuiseFirebaseService(ENV.firebase);

let memoryPartnerToken: string | null = null;

export function getPartnerToken(): string | null {
  return memoryPartnerToken;
}

export function setPartnerToken(token: string | null): void {
  memoryPartnerToken = token;
}

export async function getAuthToken(): Promise<string | null> {
  const partnerToken = getPartnerToken();
  if (partnerToken) return partnerToken;
  if (firebaseService.isConfigured) {
    return firebaseService.getIdToken();
  }
  return null;
}

export const apiClient = new ApiClient(ENV.apiBaseUrl, getAuthToken);
