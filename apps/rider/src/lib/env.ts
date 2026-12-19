import { ApiClient, DecuiseFirebaseService } from '@decuise/api-client';

export const ENV = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8787',
  wsBaseUrl: import.meta.env.VITE_WS_BASE_URL || 'ws://localhost:8787',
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

let memoryRiderToken: string | null = null;

export function getRiderToken(): string | null {
  return memoryRiderToken;
}

export function setRiderToken(token: string | null): void {
  memoryRiderToken = token;
}

export async function getAuthToken(): Promise<string | null> {
  const riderToken = getRiderToken();
  if (riderToken) return riderToken;
  if (firebaseService.isConfigured) {
    return firebaseService.getIdToken();
  }
  return null;
}

export const apiClient = new ApiClient(ENV.apiBaseUrl, getAuthToken);
