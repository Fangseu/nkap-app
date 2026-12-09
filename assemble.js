// ================================================================
// Nkap. — Assemblage des sources
// Les sources sont découpées dans src/ (src/js/*.js, src/css/*.css,
// src/index.template.html). Ce script les recolle en UN seul
// index.html, dans l'ordre donné par les marqueurs @@INCLUDE ...@@
// du gabarit (l'ordre des fichiers = l'ordre d'exécution : il compte).
//
//   node assemble.js            → écrit index.html à la racine (aperçu / tests,
//                                  clé Supabase toujours en jeton, fichier ignoré par Git)
//   require('./assemble')()     → renvoie le HTML (utilisé par build.js)
// ================================================================
const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, "src");

function assemble() {
  const tpl = fs.readFileSync(path.join(SRC, "index.template.html"), "utf8");
  return tpl.replace(/@@INCLUDE ([^@]+)@@/g, function (_, list) {
    return list.trim().split(/\s+/).map(function (f) {
      const p = path.join(SRC, f);
      if (!fs.existsSync(p)) throw new Error("[assemble] fichier manquant : src/" + f);
      return fs.readFileSync(p, "utf8");
    }).join("");
  });
}

module.exports = assemble;

if (require.main === module) {
  const out = process.argv[2] || path.join(__dirname, "index.html");
  const html = assemble();
  if (html.includes("@@INCLUDE")) { console.error("[assemble] marqueur non résolu"); process.exit(1); }
  fs.writeFileSync(out, html);
  console.log("[assemble] " + path.relative(process.cwd(), out) + " — " + html.split("\n").length + " lignes");
}
