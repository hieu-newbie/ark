const CACHE_NAME = 'ark-pocket-3d-static-v2';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Chỉ cache tài nguyên cùng nguồn gốc (tuyệt đối không chặn PeerJS/WebRTC/STUN bên ngoài)
  if (url.origin !== self.location.origin) return;

  // Bỏ qua các endpoint dev của Vite HMR để không làm kẹt phát triển
  if (
    url.pathname.includes('/@vite') ||
    url.pathname.includes('/@react-refresh') ||
    url.pathname.includes('/src/') ||
    url.pathname.includes('/node_modules/')
  ) {
    return;
  }

  // Điều hướng trang: ưu tiên mạng mới nhất (tránh lưu cache HTML lỗi 404 hoặc bản cũ gây màn hình trắng)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // File tĩnh (JS/CSS/Icons/GLB/Manifest): chỉ cache phản hồi 200 hợp lệ, tránh cache nhầm trang lỗi HTML cho JS/CSS
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          const contentType = res.headers.get('content-type') || '';
          const isCodeAsset =
            url.pathname.endsWith('.js') || url.pathname.endsWith('.css');
          const validType = !isCodeAsset || !contentType.includes('text/html');
          if (res && res.ok && res.type === 'basic' && validType) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
