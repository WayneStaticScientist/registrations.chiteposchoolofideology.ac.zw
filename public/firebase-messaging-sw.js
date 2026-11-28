/* global importScripts, firebase, clients */
importScripts("https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyBIuccc_5plQWbfbpcFjJH_SPORf5BjHMA",
  authDomain: "cloud-meeting-c3b80.firebaseapp.com",
  projectId: "cloud-meeting-c3b80",
  storageBucket: "cloud-meeting-c3b80.firebasestorage.app",
  messagingSenderId: "341999955537",
  appId: "1:341999955537:web:9ca9d2601996b351ae1270",
  measurementId: "G-B1WVBTXHWP",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || payload.data?.title || "Chitepo Notification";
  const body = payload.notification?.body || payload.data?.body || "";
  const actionUrl = payload.data?.actionUrl || "/notifications";

  self.registration.showNotification(title, {
    body,
    icon: "/apple-touch-icon.png",
    badge: "/apple-touch-icon.png",
    data: { actionUrl, notificationId: payload.data?.notificationId || "" },
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.actionUrl || "/notifications";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
