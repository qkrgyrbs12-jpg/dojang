// 늘 새것을 먼저 받는다. 끊겼거나 4초 안에 답이 없을 때만 저장해 둔 것을 연다
const C = 'dojang-1', put = async (r, s) => { if (s.ok && s.type === 'basic' && !s.redirected && !/no-store/.test(s.headers.get('cache-control') ?? '')) await (await caches.open(C)).put(r, s.clone()); return s; };
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => c.addAll(['/', '/my']))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('dojang-') && x !== C).map((x) => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('message', (e) => { if (Array.isArray(e.data?.keep)) e.waitUntil(Promise.allSettled(e.data.keep.map((u) => new URL(u, location.origin)).filter((u) => u.origin === location.origin).map(async (u) => { if (!u.pathname.startsWith('/f/') || !await caches.match(u.href)) await put(u.href, await fetch(u.href)); }))); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/og/')) return;
  e.respondWith((async () => {
    // 이름에 해시가 든 글꼴은 바뀌지 않는다
    if (u.pathname.startsWith('/f/')) return await caches.match(r) ?? put(r, await fetch(r));
    const net = fetch(r).then((s) => put(r, s)), old = async () => await caches.match(r) ?? await caches.match(r, { ignoreSearch: true });
    e.waitUntil(net.catch(() => {}));
    try { return await Promise.race([net, new Promise((_, no) => setTimeout(no, 4000))]); } catch {
      const hit = await old(); if (hit) return hit;
      if (r.mode !== 'navigate') return net;
      return net.catch(() => new Response('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>인터넷이 끊겨 있습니다</title><link rel="stylesheet" href="/style.css"><main><section class="plain"><h1>인터넷이 끊겨 있습니다.</h1><p>이 화면은 저장해 둔 적이 없습니다. <a href="/my">상담철로 가기</a></p></section></main></html>', { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }));
    }
  })());
});
