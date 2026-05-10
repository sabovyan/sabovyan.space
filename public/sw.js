const CACHE_NAME = "counter-v2";
const ASSETS = ["/", "/counter", "/manifest.webmanifest", "/favicon.svg"];

self.addEventListener("install", (event) => {
	event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
	self.skipWaiting();
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
			),
	);
	self.clients.claim();
});

self.addEventListener("fetch", (event) => {
	if (event.request.method !== "GET") return;

	if (event.request.mode === "navigate") {
		event.respondWith(fetch(event.request).catch(() => caches.match("/counter")));
		return;
	}

	event.respondWith(
		fetch(event.request).then((response) => {
			const copy = response.clone();
			caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
			return response;
		}).catch(() => {
			return caches.match(event.request);
		}),
	);
});
