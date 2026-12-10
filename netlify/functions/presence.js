// ================================================================
// Nkap. — « Je viens / Je ne viens pas » depuis la notification de réunion
// Appelée par le service worker (boutons de la notification) ou ouverte dans le
// navigateur. Lien signé (lib/push.js → liensPresence) : il ne fixe QUE la réponse
// du membre indiqué à la réunion indiquée, et seulement avant la réunion.
// Écrit dans reunion_reponses avec la clé service (le service worker n'a pas de session).
// ================================================================
const crypto = require("crypto");
const { signerPresence, sbGet, enc, dateFr } = require("../lib/push");

const SB_URL = process.env.SUPABASE_URL, SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function page(code, titre, texte) {
  return { statusCode: code, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    body: '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<title>Nkap.</title></head><body style=\"font-family:system-ui,sans-serif;max-width:420px;margin:60px auto;padding:0 20px;text-align:center;color:#111827\">" +
      "<h2>" + titre + "</h2><p style=\"color:#4b5563\">" + texte + "</p>" +
      '<p><a href="/#app" style="display:inline-block;margin-top:12px;padding:10px 18px;background:#168566;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Ouvrir Nkap.</a></p></body></html>' };
}
const esc = s => String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  const r = String(q.r || ""), m = String(q.m || ""), rep = String(q.rep || ""), s = String(q.s || "");
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(r) || !uuid.test(m) || (rep !== "oui" && rep !== "non") || !/^[0-9a-f]{32}$/.test(s))
    return page(400, "Lien invalide", "Ce lien de réponse est incomplet.");
  const attendu = signerPresence(r, m);
  if (!crypto.timingSafeEqual(Buffer.from(attendu), Buffer.from(s)))
    return page(403, "Lien invalide", "Ce lien de réponse n'est pas valable.");
  try {
    const [reu] = await sbGet("reunions?select=id,association_id,date_reunion,titre&id=eq." + enc(r));
    if (!reu) return page(404, "Réunion introuvable", "Cette réunion a peut-être été supprimée.");
    const auj = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Brussels" }).slice(0, 10);
    if (reu.date_reunion < auj) return page(410, "Réunion passée", "Cette réunion a déjà eu lieu.");
    const [mb] = await sbGet("membres?select=id,prenom&id=eq." + enc(m) + "&association_id=eq." + enc(reu.association_id));
    if (!mb) return page(404, "Membre introuvable", "Votre fiche membre n'a pas été trouvée.");
    const w = await fetch(SB_URL + "/rest/v1/reunion_reponses?on_conflict=reunion_id,membre_id", {
      method: "POST",
      headers: { apikey: SB_KEY, Authorization: "Bearer " + SB_KEY, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ association_id: reu.association_id, reunion_id: r, membre_id: m, reponse: rep, updated_at: new Date().toISOString() }),
    });
    if (!w.ok) throw new Error("écriture " + w.status + " " + (await w.text()).slice(0, 150));
    const quand = dateFr(reu.date_reunion);
    return rep === "oui"
      ? page(200, "✅ C'est noté, " + esc(mb.prenom) + " !", "Vous serez présent(e) à la réunion du " + esc(quand) + ". Merci d'avoir prévenu.")
      : page(200, "👍 C'est noté, " + esc(mb.prenom), "Vous serez absent(e) à la réunion du " + esc(quand) + ". Le bureau est prévenu.");
  } catch (e) {
    console.error("[presence]", e.message);
    return page(500, "Oups", "La réponse n'a pas pu être enregistrée. Réessayez depuis l'application.");
  }
};
