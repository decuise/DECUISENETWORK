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

const RIDER_TOKEN_KEY = 'decuise_rider_token';

function readStoredRiderToken(): string | null {
  try {
    return localStorage.getItem(RIDER_TOKEN_KEY);
  } catch {
    return null;
  }
}

let memoryRiderToken: string | null = readStoredRiderToken();

export function getRiderToken(): string | null {
  if (!memoryRiderToken) {
    memoryRiderToken = readStoredRiderToken();
  }
  return memoryRiderToken;
}

export function setRiderToken(token: string | null): void {
  memoryRiderToken = token;
  try {
    if (token) {
      localStorage.setItem(RIDER_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(RIDER_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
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
