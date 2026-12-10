/* 에니플랜 허브 PWA — Web Push + 알림 클릭 */
self.addEventListener("push", (event) => {
  let data = { title: "에니플랜 허브", body: "새 메시지", url: "/hub/messages" };
  try {
    if (event.data) {
      data = { ...data, ...event.data.json() };
    }
  } catch {
    /* ignore */
  }

  event.waitUntil(
    self.registration.showNotification(data.title || "에니플랜 허브", {
      body: data.body || "",
      icon: "/brand/anyplan-mark-dark.png",
      badge: "/brand/anyplan-mark-dark.png",
      data: { url: data.url || "/hub/messages" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/hub/messages";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(url);
      }
      return undefined;
    }),
  );
});
