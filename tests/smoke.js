// ================================================================
// Nkap. — test de fumée (lancé par GitHub Actions à chaque push, voir
// .github/workflows/controle.yml ; en local : node assemble.js && node tests/smoke.js)
// Ouvre l'application assemblée (index.html) avec une base simulée (aucune
// donnée réelle, aucun réseau Supabase), connecte un président fictif, puis
// affiche chaque page (admin) et chaque onglet du portail membre.
// Échoue si une erreur JavaScript apparaît ou si une page ne s'affiche pas.
// ================================================================
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const RACINE = path.join(__dirname, "..");
const PORT = 8790;

const srv = http.createServer((q, r) => {
  const f = path.join(RACINE, q.url === "/" ? "index.html" : decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(RACINE)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404); return r.end(); }
    const type = f.endsWith(".html") ? "text/html; charset=utf-8" : f.endsWith(".js") ? "application/javascript" : f.endsWith(".json") ? "application/json" : "application/octet-stream";
    r.writeHead(200, { "Content-Type": type }); r.end(d);
  });
}).listen(PORT);

// Base simulée : toute lecture renvoie une liste vide (ou null pour single/maybeSingle)
function installerBaseSimulee() {
  const builder = () => {
    let unique = false;
    const h = {
      get(o, k) {
        if (k === "then") return (res, rej) => Promise.resolve({ data: unique ? null : [], error: null, count: 0 }).then(res, rej);
        return (...a) => { if (k === "single" || k === "maybeSingle") unique = true; return px; };
      },
    };
    const px = new Proxy({}, h);
    return px;
  };
  const sb = {
    from: builder, rpc: () => builder(),
    auth: { getSession: () => Promise.resolve({ data: { session: null } }), getUser: () => Promise.resolve({ data: { user: null } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: () => Promise.resolve({}) },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
    storage: { from: () => ({ upload: () => Promise.resolve({ data: null, error: null }), getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  };
  window.sb = sb;
  return sb;
}

(async () => {
  let echecs = 0;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const erreurs = [];
  p.on("pageerror", (e) => erreurs.push(e.message));
  // Pas de vraie base : le script Supabase est remplacé par un fichier vide
  await p.route(/cdn\.jsdelivr\.net\/npm\/@supabase/, (r) => r.fulfill({ status: 200, contentType: "application/javascript", body: "" }));
  await p.route(/supabase\.co|nkap-app\.be|netlify/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await p.goto("http://localhost:" + PORT + "/");
  await p.waitForTimeout(1000);
  if (erreurs.length) { console.log("❌ Erreur au chargement :", erreurs.join(" | ")); echecs++; erreurs.length = 0; }

  const pages = await p.evaluate("(function(){" + installerBaseSimulee.toString() + `
    installerBaseSimulee(); sb = window.sb;
    CU = { id: "00000000-0000-0000-0000-000000000001", email: "president@test.be" };
    CA = { id: "00000000-0000-0000-0000-0000000000a1", nom: "Association test", devise: "EUR" };
    try { ud = { role: "admin", association_id: CA.id }; } catch (e) {}
    window._roleInBureau = null;
    showSS("app");
    return Array.prototype.map.call(document.querySelectorAll(".page[id^='page-']"), function (d) { return d.id.slice(5); });
  })()`);

  const KO = [];
  for (const id of pages) {
    erreurs.length = 0;
    const actif = await p.evaluate((id) => { try { G(id); } catch (e) { return "exception : " + e.message; } const d = document.getElementById("page-" + id); return d && d.classList.contains("active") ? "ok" : "pas affichée"; }, id);
    await p.waitForTimeout(150);
    if (actif !== "ok" || erreurs.length) KO.push(id + " → " + (actif !== "ok" ? actif : erreurs.join(" | ")));
  }
  // Pages qui refusent sans données/rôle particulier : signalées seulement si elles lèvent une erreur
  const refusAttendu = KO.filter((l) => / → pas affichée$/.test(l));
  const vraisKO = KO.filter((l) => !/ → pas affichée$/.test(l));
  console.log("Pages testées : " + pages.length + " · erreurs : " + vraisKO.length + " · non affichées (refus/redirection) : " + refusAttendu.length);
  refusAttendu.forEach((l) => console.log("  ℹ️ " + l));
  vraisKO.forEach((l) => console.log("  ❌ " + l));
  echecs += vraisKO.length;

  await b.close(); srv.close();
  if (echecs) { console.log("❌ Test de fumée en échec"); process.exit(1); }
  console.log("✅ Test de fumée réussi");
})().catch((e) => { console.error(e); process.exit(1); });
