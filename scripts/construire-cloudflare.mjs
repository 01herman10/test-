// Prépare le dossier dist/ publié sur Cloudflare Pages : uniquement les pages publiques.
// Les fonctions, les tests, les scripts, node_modules et la configuration ne sont pas publiés
// (sur Netlify, ce rôle était tenu par les redirections 404 de netlify.toml).
// Lancement : npm run cf:build
import { cpSync, rmSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const racine = fileURLToPath(new URL("..", import.meta.url));
const dist = join(racine, "dist");
const PUBLIC = ["index.html", "404.html", "presence.js", "douane", "photos", "suivi", "verification", "vitrine"];

// Équivalent des redirections de netlify.toml. L'espace admin (Decap CMS) se connecte à GitHub
// par le service OAuth de Netlify : il reste donc sur Netlify, où il continue de fonctionner.
const REDIRECTIONS = `# Fichier généré par scripts/construire-cloudflare.mjs
/outils/galerie.html  /vitrine/  301
/outils/*  /  301
/admin  https://douane-afrique.netlify.app/admin/  302
/admin/*  https://douane-afrique.netlify.app/admin/  302
`;

// Adresses qui passent par les fonctions (functions/) ; tout le reste est servi comme fichier.
// Écrit à la main pour couvrir aussi « /api » et « /verification/merci/ » avec la barre finale.
const ROUTES = {
  version: 1,
  description: "Généré par scripts/construire-cloudflare.mjs",
  include: ["/api", "/api/*", "/verification/merci", "/verification/merci/"],
  exclude: [],
};

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const element of PUBLIC) {
  const source = join(racine, element);
  if (!existsSync(source)) throw new Error("Fichier manquant : " + element);
  cpSync(source, join(dist, element), { recursive: true });
}
writeFileSync(join(dist, "_redirects"), REDIRECTIONS);
writeFileSync(join(dist, "_routes.json"), JSON.stringify(ROUTES, null, 2) + "\n");
console.log("dist/ prêt : " + PUBLIC.join(", ") + ", _redirects, _routes.json");
