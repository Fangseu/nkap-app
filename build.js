// ================================================================
// Nkap. — Étape de build Netlify
// Recolle les sources de src/ en un seul index.html (assemble.js),
// puis remplace le jeton __SUPABASE_ANON_KEY__ par la
// vraie clé (variable d'environnement SUPABASE_ANON_KEY sur Netlify),
// pour ne plus avoir cette clé en clair dans le dépôt Git (public).
//
// La clé "anon" Supabase reste visible côté navigateur une fois le
// site déployé (c'est normal et sans risque — la sécurité réelle
// vient des règles RLS côté Supabase, pas du secret de cette clé) ;
// ce script sert uniquement à éviter qu'elle traîne en clair dans
// l'historique Git public.
// ================================================================

const fs = require("fs");
const path = require("path");

const SRC = __dirname;
const DIST = path.join(__dirname, "dist");

const anonKey = process.env.SUPABASE_ANON_KEY;
if (!anonKey) {
  console.error("[build] SUPABASE_ANON_KEY manquante — build interrompu (l'ancien déploiement reste en ligne).");
  process.exit(1);
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// index.html est recollé à partir de src/ (voir assemble.js) — on ne lit plus un index.html à la racine.
let html = require("./assemble")();
if (html.includes("@@INCLUDE")) {
  console.error("[build] Marqueur @@INCLUDE non résolu — build interrompu.");
  process.exit(1);
}
if (!html.includes("__SUPABASE_ANON_KEY__")) {
  console.error("[build] Jeton __SUPABASE_ANON_KEY__ introuvable dans index.html — build interrompu.");
  process.exit(1);
}
html = html.split("__SUPABASE_ANON_KEY__").join(anonKey);
if (html.includes("__SUPABASE_ANON_KEY__")) {
  console.error("[build] Le jeton est toujours présent après remplacement — build interrompu.");
  process.exit(1);
}
// Version du déploiement : une page restée ouverte la compare à /version.json (67-nouveautes.js)
const version = String(process.env.COMMIT_REF || process.env.DEPLOY_ID || Date.now()).slice(0, 40);
html = html.split("__NK_VERSION__").join(version);
fs.writeFileSync(path.join(DIST, "version.json"), JSON.stringify({ v: version }));
fs.writeFileSync(path.join(DIST, "index.html"), html);

fs.copyFileSync(path.join(SRC, "manifest.json"), path.join(DIST, "manifest.json"));
// Service worker des notifications push : doit être servi à la racine du site (/sw.js)
fs.copyFileSync(path.join(SRC, "sw.js"), path.join(DIST, "sw.js"));
// Page publique « Confidentialité et mentions légales » (/confidentialite.html)
fs.copyFileSync(path.join(SRC, "confidentialite.html"), path.join(DIST, "confidentialite.html"));
// Conditions générales d'utilisation (/cgu.html), acceptées à la création d'une association
fs.copyFileSync(path.join(SRC, "cgu.html"), path.join(DIST, "cgu.html"));

fs.mkdirSync(path.join(DIST, "icons"), { recursive: true });
for (const f of fs.readdirSync(path.join(SRC, "icons"))) {
  fs.copyFileSync(path.join(SRC, "icons", f), path.join(DIST, "icons", f));
}

// Visuels promo (captures/cartes pour réseaux sociaux) : dossier optionnel,
// copié tel quel s'il existe, pour qu'il survive aux déploiements normaux
// (qui relancent ce script et videraient sinon dist/ à chaque fois).
const promoSrc = path.join(SRC, "promo");
if (fs.existsSync(promoSrc)) {
  fs.mkdirSync(path.join(DIST, "promo"), { recursive: true });
  for (const f of fs.readdirSync(promoSrc)) {
    fs.copyFileSync(path.join(promoSrc, f), path.join(DIST, "promo", f));
  }
}

// Médias copiés tels quels : guide vidéo (videos/guide) et page d'accueil (landing : vidéo de présentation, captures, logo)
// vendor : bibliothèque Supabase hébergée sur le site (version figée, plus de CDN externe)
for (const dir of ["videos", "landing", "vendor"]) {
  const src = path.join(SRC, dir);
  if (fs.existsSync(src)) fs.cpSync(src, path.join(DIST, dir), { recursive: true, filter: f => !f.endsWith(".html") });
}

console.log("[build] OK —", DIST);
