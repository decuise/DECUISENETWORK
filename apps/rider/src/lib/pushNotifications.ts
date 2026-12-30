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

const APP_TYPE = 'rider' as const;
const APP_VERSION = '1.0.0';
const CHANNEL_ID = 'decuise_rider_dispatch_v2';
const DELIVERY_ACTION_TYPE_ID = 'RIDER_DELIVERY_OFFER';
const TOKEN_KEY = 'decuise_rider_fcm_token';
const DEVICE_ID_KEY = 'decuise_rider_device_id';
const PERM_PROMPTED_KEY = 'decuise_rider_push_prompted';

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

function isAllowedRiderRoute(route: string | undefined): route is string {
  if (!route) return false;
  const r = route.trim();
  if (!r.startsWith('/') || r.includes('://') || r.includes('..') || r.includes('\\')) return false;
  const allowed = ['/', '/history', '/earnings', '/profile'];
  return allowed.some((p) => r === p || (p !== '/' && r.startsWith(`${p}/`)));
}

export function resolveRiderNotificationRoute(data: Record<string, string>): string {
  if (isAllowedRiderRoute(data.route)) return data.route.trim();
  const type = (data.type || data.category || '').toUpperCase();
  if (type.includes('EARNING') || type.includes('PAYOUT')) return '/earnings';
  if (type.includes('HISTORY')) return '/history';
  if (type.includes('ACCOUNT') || type.includes('PROFILE')) return '/profile';
  return '/';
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
    console.warn('[FCM][rider] Failed to register token with backend:', err);
  }
}

async function ensureChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  const channel: Channel = {
    id: CHANNEL_ID,
    name: 'Delivery Requests (Alert Sound)',
    description: 'Loud high-priority alert for new delivery offers with Accept/Reject actions',
    importance: 5,
    visibility: 1,
    sound: 'order_alert',
    vibration: true,
    lights: true,
  };
  await PushNotifications.createChannel(channel).catch(() => {});
  await LocalNotifications.registerActionTypes({
    types: [
      {
        id: DELIVERY_ACTION_TYPE_ID,
        actions: [
          {
            id: 'ACCEPT_DELIVERY',
            title: '✓ ACCEPT ORDER',
            foreground: true,
          },
          {
            id: 'REJECT_DELIVERY',
            title: '✕ REJECT',
            destructive: true,
            foreground: false,
          },
        ],
      },
    ],
  }).catch(() => {});
}

async function attachListeners(): Promise<void> {
  if (listenersInitialized || !Capacitor.isNativePlatform()) return;
  listenersInitialized = true;

  await PushNotifications.addListener('registration', (token: Token) => {
    storeFcmToken(token.value);
    void sendTokenToBackend(token.value, activePermissionStatus);
  });

  await PushNotifications.addListener('registrationError', (err) => {
    console.warn('[FCM][rider] Registration error:', err.error);
  });

  await PushNotifications.addListener('pushNotificationReceived', (notification: PushNotificationSchema) => {
    const data = normalizeData(notification.data as Record<string, unknown> | undefined);
    const route = resolveRiderNotificationRoute(data);
    const isOffer = (data.type || '').toUpperCase().includes('DELIVERY_ASSIGNED') && Boolean(data.order_id);
    const offerTime = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
    const orderNo = data.order_number ? `Order #${data.order_number}` : 'New Delivery';
    void LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Date.now() % 2147483000),
          title: notification.title || 'New Delivery Offer!',
          body: notification.body || `${orderNo} • Respond within 60s`,
          largeBody: isOffer
            ? `${orderNo}\nReceived at ${offerTime} • Respond within 60s\n\nTap ACCEPT ORDER to take this delivery or REJECT to skip.`
            : notification.body || '',
          summaryText: isOffer ? `Offer • ${offerTime}` : 'DECuise Rider',
          actionTypeId: isOffer ? DELIVERY_ACTION_TYPE_ID : undefined,
          channelId: CHANNEL_ID,
          sound: 'order_alert.mp3',
          autoCancel: true,
          extra: { ...data, route },
        },
      ],
    }).catch(() => {});
  });

  await LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
    const data = normalizeData(action.notification.extra as Record<string, unknown> | undefined);
    const orderId = data.order_id;
    if (action.actionId === 'ACCEPT_DELIVERY' && orderId) {
      void apiClient
        .post(`/api/v1/riders/deliveries/${orderId}/accept`, {})
        .catch(() => {})
        .finally(() => currentNavigateHandler?.('/'));
      return;
    }
    if (action.actionId === 'REJECT_DELIVERY' && orderId) {
      void apiClient.post(`/api/v1/riders/deliveries/${orderId}/reject`, {}).catch(() => {});
      return;
    }
    const route = resolveRiderNotificationRoute(data);
    currentNavigateHandler?.(route);
  });

  await PushNotifications.addListener('pushNotificationActionPerformed', (action: ActionPerformed) => {
    const data = normalizeData(action.notification.data as Record<string, unknown> | undefined);
    const route = resolveRiderNotificationRoute(data);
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

export async function initializeRiderPush(): Promise<PermissionStatus['receive'] | 'unsupported'> {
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

export async function requestRiderPushPermissionManually(): Promise<PermissionStatus['receive'] | 'unsupported'> {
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

export async function unregisterRiderPushToken(): Promise<void> {
  const token = getStoredFcmToken();
  if (!token) return;
  try {
    await apiClient.post('/api/v1/devices/unregister', { fcm_token: token });
  } catch {
    // ignore network failure on logout
  }
}
