// The old "api" cache can be shared by unrelated apps on this origin.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const base = new URL('api', self.registration.scope);
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const url = new URL(request.url);
        if (url.origin === base.origin &&
            (url.pathname === base.pathname || url.pathname.startsWith(base.pathname + '/'))) {
          await cache.delete(request, {ignoreVary:true});
        }
      }
    }
  })());
});
