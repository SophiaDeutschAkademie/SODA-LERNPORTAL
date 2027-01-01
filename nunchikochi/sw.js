/* 눈치코치의 휴대폰 알림만 맡습니다. 화면과 자료는 저장해 두지 않습니다(늘 새것을 받음).
   알림은 서버(Cloudflare Worker soda-nunchikochi)가 학생이 정한 시간에 보냅니다. 내용: {web_push:8030, notification:{title, body, navigate}} */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let n = {};
  try { n = e.data.json().notification || {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification(n.title || '눈치코치', { body: n.body || '공부할 시간이에요.', lang: 'ko', icon: 'icon-192.png', badge: 'badge-96.png', tag: 'nunchikochi', data: n.navigate || self.registration.scope }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    const c = l.find(x => x.url.startsWith(self.registration.scope));
    return c ? c.focus() : self.clients.openWindow(e.notification.data);
  }));
});
