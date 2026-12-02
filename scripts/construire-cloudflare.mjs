// Prépare le dossier dist/ publié sur Cloudflare Pages : uniquement les pages publiques.
// Les fonctions, les tests, les scripts, node_modules et la configuration ne sont pas publiés
// (sur Netlify, ce rôle était tenu par les redirections 404 de netlify.toml).
// Lancement : npm run cf:build
import { cpSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const racine = fileURLToPath(new URL("..", import.meta.url));
const dist = join(racine, "dist");
// index.html = la vitrine (page d'accueil) ; calculateur/ = le calculateur ; vitrine/ = images, styles et bibliothèques de la vitrine.
const PUBLIC = ["index.html", "404.html", "presence.js", "calculateur", "douane", "i18n", "lib", "photos", "suivi", "verification", "vitrine"];

// Réglages publics lus dans wrangler.toml ([vars]).
const config = readFileSync(join(racine, "wrangler.toml"), "utf8");
const variable = (nom) => (config.match(new RegExp("^" + nom + '\\s*=\\s*"([^"]*)"', "m")) || [])[1] || "";
const SITE_URL = variable("SITE_URL").replace(/\/+$/, "");
const ADMIN_CLOUDFLARE = Boolean(variable("GITHUB_CLIENT_ID") && SITE_URL);

// Équivalent des redirections de netlify.toml. Tant que la connexion GitHub n'est pas réglée sur Cloudflare,
// l'espace admin (Decap CMS) renvoie vers celui de Netlify, qui fonctionne.
// La vitrine est la page d'accueil : son ancienne adresse y renvoie (les images et styles de /vitrine/… restent servis).
const REDIRECTIONS = `# Fichier généré par scripts/construire-cloudflare.mjs
/vitrine  /  301
/vitrine/  /  301
/vitrine/index.html  /  301
/outils/galerie.html  /  301
/outils/*  /calculateur/  301
${ADMIN_CLOUDFLARE ? "" : "/admin  https://douane-afrique.netlify.app/admin/  302\n/admin/*  https://douane-afrique.netlify.app/admin/  302\n"}`;

// En-têtes de sécurité. La politique de contenu (CSP) n'autorise que ce site, Google Fonts et les scripts du site :
// une page ne peut ni charger un script d'ailleurs ni envoyer des données à un autre site.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");
const ENTETES = `# Fichier généré par scripts/construire-cloudflare.mjs
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Strict-Transport-Security: max-age=31536000

${["/", "/calculateur/*", "/verification/*", "/vitrine/*", "/suivi/*"].map((p) => `${p}\n  Content-Security-Policy: ${CSP}\n  X-Frame-Options: DENY\n`).join("\n")}`;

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
if (ADMIN_CLOUDFLARE) {
  // Espace admin servi par Cloudflare : connexion GitHub par /api/auth et /api/callback (functions/api/).
  cpSync(join(racine, "admin"), join(dist, "admin"), { recursive: true });
  const cheminConfig = join(dist, "admin", "config.yml");
  const configAdmin = readFileSync(cheminConfig, "utf8").replace(
    /^backend:\n  name: github\n/m,
    `backend:\n  name: github\n  base_url: ${SITE_URL}\n  auth_endpoint: api/auth\n  auth_scope: public_repo\n`
  );
  if (!configAdmin.includes("auth_endpoint: api/auth")) throw new Error("admin/config.yml : bloc « backend » introuvable.");
  writeFileSync(cheminConfig, configAdmin);
}
writeFileSync(join(dist, "_redirects"), REDIRECTIONS);
writeFileSync(join(dist, "_headers"), ENTETES);
writeFileSync(join(dist, "_routes.json"), JSON.stringify(ROUTES, null, 2) + "\n");
console.log("dist/ prêt : " + PUBLIC.join(", ") + (ADMIN_CLOUDFLARE ? ", admin (connexion Cloudflare)" : " (admin → Netlify)") + ", _redirects, _headers, _routes.json");
