// Guarda o app no aparelho para abrir sem internet. Os arquivos do app vêm da rede sempre que ela existir.
const C = "meu-plano-v7";
const BASE = ["./", "estilo.css", "app.js", "dados.js", "agenda.js", "regras.js", "ia.js", "financeiro.jsx", "financeiro.css", "manifest.webmanifest", "icone-180.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("meu-plano-") && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const guardar = (r) => { if (r.ok || r.type === "opaque") { const c = r.clone(); e.waitUntil(caches.open(C).then((x) => x.put(e.request, c))); } return r; };
  if (u.origin === location.origin) e.respondWith(fetch(e.request, { cache: "no-cache" }).then(guardar).catch(() => caches.match(e.request, { ignoreSearch: true })));
  else if ((u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/")) || u.hostname === "cdnjs.cloudflare.com" || /^fonts\.(gstatic|googleapis)\.com$/.test(u.hostname))
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then(guardar)));
});
