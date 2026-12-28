import { Capacitor } from '@capacitor/core';
import {
  ActionPerformed,
  Channel,
  PermissionStatus,
  PushNotifications,
  PushNotificationSchema,
  Token,
} from '@capacitor/push-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
import { apiClient } from './env';

export interface IncomingPushPayload {
  title: string;
  body: string;
  route: string;
  data: Record<string, string>;
}

const APP_TYPE = 'customer' as const;
const APP_VERSION = '1.0.0';
const CHANNEL_ID = 'decuise_customer_orders';
const TOKEN_KEY = 'decuise_customer_fcm_token';
const DEVICE_ID_KEY = 'decuise_customer_device_id';
const PERM_PROMPTED_KEY = 'decuise_customer_push_prompted';

let listenersInitialized = false;
let currentNavigateHandler: ((route: string) => void) | null = null;
let activePermissionStatus: PermissionStatus['receive'] = 'prompt';

function getOrCreateDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `android-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return `android-${Date.now()}`;
  }
}

export function getStoredFcmToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function storeFcmToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

function normalizeData(raw: Record<string, unknown> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined && v !== null) out[k] = String(v);
  }
  return out;
}

function isAllowedCustomerRoute(route: string | undefined): route is string {
  if (!route) return false;
  const r = route.trim();
  if (!r.startsWith('/') || r.includes('://') || r.includes('..') || r.includes('\\')) return false;
  const allowed = ['/', '/orders', '/notifications', '/support', '/payments', '/addresses'];
  return allowed.some((p) => r === p || (p !== '/' && r.startsWith(`${p}/`)));
}

export function resolveCustomerNotificationRoute(data: Record<string, string>): string {
  if (isAllowedCustomerRoute(data.route)) return data.route.trim();
  const orderId = data.order_id || data.reference_id || data.orderId;
  const type = (data.type || data.category || '').toUpperCase();

  if (orderId && /^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
    if (type.includes('PAYMENT') || type.includes('REFUND')) return `/orders/${orderId}/payment`;
    return `/orders/${orderId}/track`;
  }
  if (type.includes('PROMO') || type.includes('OFFER')) return '/';
  if (type.includes('SUPPORT')) return '/support';
  return '/notifications';
}

async function sendTokenToBackend(token: string, permissionStatus: PermissionStatus['receive']): Promise<void> {
  try {
    await apiClient.post('/api/v1/devices/register', {
      app_type: APP_TYPE,
      fcm_token: token,
      platform: 'android',
      device_id: getOrCreateDeviceId(),
      app_version: APP_VERSION,
      permission_status: permissionStatus,
    });
  } catch (err) {
    console.warn('[FCM][customer] Failed to register token with backend:', err);
  }
}

async function ensureChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  const channel: Channel = {
    id: CHANNEL_ID,
    name: 'Order Updates',
    description: 'Live order status, rider arrival, and payment updates',
    importance: 5,
    visibility: 1,
    sound: 'default',
    vibration: true,
  };
  await PushNotifications.createChannel(channel).catch(() => {});
}

async function attachListeners(): Promise<void> {
  if (listenersInitialized || !Capacitor.isNativePlatform()) return;
  listenersInitialized = true;

  await PushNotifications.addListener('registration', (token: Token) => {
    storeFcmToken(token.value);
    void sendTokenToBackend(token.value, activePermissionStatus);
  });

  await PushNotifications.addListener('registrationError', (err) => {
    console.warn('[FCM][customer] Registration error:', err.error);
  });

  await PushNotifications.addListener('pushNotificationReceived', (notification: PushNotificationSchema) => {
    const data = normalizeData(notification.data as Record<string, unknown> | undefined);
    const route = resolveCustomerNotificationRoute(data);
    void LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Date.now() % 2147483000),
          title: notification.title || 'Order Update',
          body: notification.body || '',
          channelId: CHANNEL_ID,
          sound: 'default',
          extra: { ...data, route },
        },
      ],
    }).catch(() => {});
  });

  await LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
    const data = normalizeData(action.notification.extra as Record<string, unknown> | undefined);
    const route = resolveCustomerNotificationRoute(data);
    currentNavigateHandler?.(route);
  });

  await PushNotifications.addListener('pushNotificationActionPerformed', (action: ActionPerformed) => {
    const data = normalizeData(action.notification.data as Record<string, unknown> | undefined);
    const route = resolveCustomerNotificationRoute(data);
    currentNavigateHandler?.(route);
  });
}

export function setPushHandlers(opts: {
  onForegroundNotification: (n: IncomingPushPayload) => void;
  onNavigate: (route: string) => void;
}): void {
  void opts.onForegroundNotification;
  currentNavigateHandler = opts.onNavigate;
}

/**
 * Initializes FCM on native Android for an authenticated customer.
 * Requests Android 13+ runtime permission once (never nags repeatedly after denial).
 */
export async function initializeCustomerPush(): Promise<PermissionStatus['receive'] | 'unsupported'> {
  if (!Capacitor.isNativePlatform()) return 'unsupported';

  await ensureChannel();
  await attachListeners();

  let status = await PushNotifications.checkPermissions();
  activePermissionStatus = status.receive;

  if (status.receive === 'prompt' || status.receive === 'prompt-with-rationale') {
    const alreadyPrompted = (() => {
      try {
        return localStorage.getItem(PERM_PROMPTED_KEY) === 'true';
      } catch {
        return false;
      }
    })();
    if (!alreadyPrompted) {
      try {
        localStorage.setItem(PERM_PROMPTED_KEY, 'true');
      } catch {
        // ignore storage errors
      }
      status = await PushNotifications.requestPermissions();
      activePermissionStatus = status.receive;
    }
  }

  if (status.receive === 'granted') {
    await PushNotifications.register();
    const existing = getStoredFcmToken();
    if (existing) {
      void sendTokenToBackend(existing, status.receive);
    }
  }

  return status.receive;
}

/**
 * Re-requests permission when user explicitly taps "Enable Notifications".
 */
export async function requestCustomerPushPermissionManually(): Promise<PermissionStatus['receive'] | 'unsupported'> {
  if (!Capacitor.isNativePlatform()) return 'unsupported';
  await ensureChannel();
  await attachListeners();
  const status = await PushNotifications.requestPermissions();
  activePermissionStatus = status.receive;
  if (status.receive === 'granted') {
    await PushNotifications.register();
  }
  return status.receive;
}

/**
 * Deactivates the current FCM token on the backend before logout completes.
 */
export async function unregisterCustomerPushToken(): Promise<void> {
  const token = getStoredFcmToken();
  if (!token) return;
  try {
    await apiClient.post('/api/v1/devices/unregister', { fcm_token: token });
  } catch {
    // ignore network failure on logout
  }
}
