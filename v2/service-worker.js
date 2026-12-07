const CACHE_NAME = 'hanitech-pharmacy-v2-cache-v1';

// Offline እንዲቀመጡ የሚፈለጉ ዋና ዋና ፋይሎች
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json'
];

// 1. Install Event: ዋና ዋና ፋይሎችን Cache ያደርጋል
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('HaniTech Service Worker v2: Caching app shell');
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// 2. Activate Event: አሮጌ Cache ካለ ያጸዳል
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('HaniTech Service Worker v2: Clearing old cache', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// 3. Fetch Event: Network-First ስትራቴጂ (አዲስ ኮድ ሲጫን ወዲያውኑ እንዲያሳይ እና Firebase እንዳይስተጓጎል)
self.addEventListener('fetch', (event) => {
  const url = event.request.url;

  // Firebase እና Google APIs ጥያቄዎችን Service Worker እንዳይነካቸው በቀጥታ ወደ ኢንተርኔት እንዲያልፉ ማድረግ
  if (
    event.request.method !== 'GET' ||
    url.includes('firestore.googleapis.com') ||
    url.includes('identitytoolkit.googleapis.com') ||
    url.includes('securetoken.googleapis.com') ||
    url.includes('firebase')
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        // ትክክለኛ ምላሽ ከመጣ Cache ውስጥ ያስቀምጣል
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        // ኢንተርኔት ከሌለ ከ Cache ውስጥ ይሰጣል
        return caches.match(event.request);
      })
  );
});
