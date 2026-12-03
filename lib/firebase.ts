import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
} from "firebase/analytics";
import {
  getMessaging,
  getToken,
  isSupported as isMessagingSupported,
  onMessage,
  type MessagePayload,
} from "firebase/messaging";

export const firebaseConfig = {
  apiKey: "AIzaSyBIuccc_5plQWbfbpcFjJH_SPORf5BjHMA",
  authDomain: "cloud-meeting-c3b80.firebaseapp.com",
  projectId: "cloud-meeting-c3b80",
  storageBucket: "cloud-meeting-c3b80.firebasestorage.app",
  messagingSenderId: "341999955537",
  appId: "1:341999955537:web:9ca9d2601996b351ae1270",
  measurementId: "G-B1WVBTXHWP",
};

export const FCM_VAPID_KEY =
  "BHeEm3HbjNIcaoHhUTsmGE8cQlckHuAG05P4sZLkjm_v-xrTbhEGVBtNaO8KsePZMG8kSIT9NLQNk6dUFySyRFw";

export function getFirebaseApp() {
  return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

export async function initFirebaseAnalytics() {
  if (typeof window === "undefined") return null;
  try {
    const supported = await isAnalyticsSupported();

    if (!supported) return null;

    return getAnalytics(getFirebaseApp());
  } catch {
    return null;
  }
}

export async function registerFcmPushToken(
  saveToken: (token: string) => Promise<unknown>,
  options?: { promptPermission?: boolean },
): Promise<{
  status: "granted" | "denied" | "default" | "unsupported";
  token?: string;
}> {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator)
  ) {
    return { status: "unsupported" };
  }

  try {
    const supported = await isMessagingSupported();

    if (!supported) return { status: "unsupported" };

    let permission = Notification.permission;

    if (permission === "default" && options?.promptPermission) {
      permission = await Notification.requestPermission();
    }

    if (permission !== "granted") {
      return { status: permission };
    }

    const registration = await navigator.serviceWorker.register(
      "/firebase-messaging-sw.js",
    );
    const messaging = getMessaging(getFirebaseApp());
    const token = await getToken(messaging, {
      vapidKey: FCM_VAPID_KEY,
      serviceWorkerRegistration: registration,
    });

    if (token) {
      await saveToken(token);

      return { status: "granted", token };
    }

    return { status: "granted" };
  } catch (err) {
    console.warn("[FCM] Token registration skipped:", err);

    return { status: Notification.permission };
  }
}

export async function listenForegroundFcmMessages(
  onPayload: (payload: MessagePayload) => void,
): Promise<() => void> {
  if (typeof window === "undefined") return () => {};
  try {
    const supported = await isMessagingSupported();

    if (!supported) return () => {};
    const messaging = getMessaging(getFirebaseApp());

    return onMessage(messaging, onPayload);
  } catch {
    return () => {};
  }
}
