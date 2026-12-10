// Nkap. — service worker (servi à la racine : /sw.js, copié par build.js)
// Rôle : recevoir les notifications push même quand l'application est fermée,
// et ouvrir l'application quand on touche la notification.
// Volontairement AUCUNE mise en cache des pages : sinon des membres resteraient
// sur une ancienne version de l'application après une mise en ligne.
"use strict";

self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

// Notification envoyée par le serveur (fonction Netlify push-evenement)
self.addEventListener("push", function (e) {
  var d = { title: "Nkap.", body: "Nouvelle notification", url: "/#app", tag: "nkap" };
  try { if (e.data) d = Object.assign(d, e.data.json()); } catch (err) {}
  var opts = {
    body: d.body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: d.tag || "nkap",
    renotify: true,
    data: { url: d.url || "/#app", presence: d.presence || null }
  };
  // Boutons « Je viens / Je ne viens pas » (Android, ordinateur ; ignorés par iPhone)
  if (d.actions && d.presence) opts.actions = d.actions.slice(0, 2);
  e.waitUntil(self.registration.showNotification(d.title, opts));
});

// Toucher la notification → ramène l'application au premier plan (ou l'ouvre)
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var data = e.notification.data || {};
  // Bouton « Je viens / Je ne viens pas » : réponse enregistrée sans ouvrir l'application
  if (e.action && data.presence && data.presence[e.action]) {
    var ok = e.action === "oui";
    e.waitUntil(fetch(data.presence[e.action], { credentials: "omit" }).then(function (r) {
      return self.registration.showNotification(r.ok ? (ok ? "✅ Présence confirmée" : "👍 Absence notée") : "Réponse non enregistrée",
        { body: r.ok ? "Merci, le bureau est prévenu." : "Ouvrez l'application pour répondre.", icon: "/icons/icon-192.png", tag: "presence-ok", data: { url: data.url } });
    }).catch(function () {
      return self.registration.showNotification("Réponse non enregistrée", { body: "Pas de connexion. Réessayez depuis l'application.", icon: "/icons/icon-192.png", tag: "presence-ok", data: { url: data.url } });
    }));
    return;
  }
  var cible = data.url || "/#app";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (cls) {
    for (var i = 0; i < cls.length; i++) {
      if (cls[i].focus) {
        // Application déjà ouverte : on lui demande d'afficher le bon onglet
        try { cls[i].postMessage({ type: "NK_OUVRIR", url: cible }); } catch (err) {}
        return cls[i].focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(cible);
  }));
});

// Notifications locales demandées par la page ouverte (postMessage)
self.addEventListener("message", function (e) {
  if (e.data && e.data.type === "SHOW_NOTIF") {
    self.registration.showNotification(e.data.title || "Nkap.", {
      body: e.data.body || "", icon: "/icons/icon-192.png", tag: e.data.tag || "nkap-local",
      data: { url: e.data.url || "/#app" }
    });
  }
});
