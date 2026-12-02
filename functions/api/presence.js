// Visiteurs en direct, anonymes (aucun cookie, aucune donnée personnelle).
// Version Cloudflare Pages Functions de netlify/functions/api-presence.mjs (stockage D1, pays donné par Cloudflare).
//   POST /api/presence  public  : signal envoyé toutes les 30 s par les pages ({ id, page, source, appareil, debut, depart })
//   GET  /api/presence  privé   : qui est sur le site en ce moment, et le total des dernières 24 h
//   DELETE /api/presence?id=…  ou  ?tout=oui   privé : efface une visite (tests) ou remet les compteurs à zéro
import { refuserSiNonAutorise } from "../../cloudflare/acces.js";
import { magasin } from "../../cloudflare/stockage.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIF_MS = 75 * 1000;          // vu dans les 75 dernières secondes = sur le site
const GARDE_MS = 24 * 3600 * 1000;   // on garde 24 h pour le total du jour
const PAGES = { "/": "Vitrine", "/calculateur/": "Calculateur", "/verification/": "Vérification", "/verification/merci/": "Demande envoyée", "/vitrine/": "Vitrine" };
const SOURCES = ["TikTok", "WhatsApp", "Facebook", "Instagram", "YouTube", "Google", "Autre site", "Direct"];
// Robots d'indexation et navigateurs automatiques : jamais comptés comme visiteurs.
const ROBOT = /\b(bot|crawler|spider)\b|googlebot|bingbot|yandexbot|baiduspider|duckduckbot|applebot|petalbot|ahrefsbot|semrushbot|bytespider|slurp|headlesschrome|lighthouse|inspectiontool|facebookexternalhit/i;
const texte = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

let nomsPays = null;
function nomPays(code) {
  // XX : pays inconnu ; T1 : réseau Tor (codes propres à Cloudflare).
  if (!code || code === "XX" || code === "T1") return "";
  try {
    nomsPays = nomsPays || new Intl.DisplayNames(["fr"], { type: "region" });
    return nomsPays.of(code) || code;
  } catch {
    return code;
  }
}

async function signal(req, env) {
  if (ROBOT.test(req.headers.get("user-agent") || "")) return new Response(null, { status: 204 });
  let c;
  try { c = JSON.parse((await req.text()).slice(0, 2000)); } catch { return Response.json({ erreur: "Format invalide." }, { status: 400 }); }
  if (!c || typeof c !== "object" || !UUID.test(c.id || "")) return Response.json({ erreur: "Identifiant invalide." }, { status: 400 });
  const id = c.id.toLowerCase();
  const maintenant = Date.now();
  const page = texte(c.page, 80);
  const st = magasin(env, "presence");
  if (c.depart) {
    // Le visiteur quitte la page : il n'est plus « en direct », mais reste compté dans le total des 24 h.
    // Si le signal de départ arrive après celui de la page suivante (changement de page), on l'ignore.
    const fiche = await st.get(id);
    if (fiche && !fiche.parti && (!page || fiche.page === (PAGES[page] || page))) await st.set(id, { ...fiche, parti: maintenant });
    return new Response(null, { status: 204 });
  }
  const debut = Number.isFinite(c.debut) && c.debut <= maintenant && maintenant - c.debut < GARDE_MS ? c.debut : maintenant;
  await st.set(id, {
    page: PAGES[page] || page || "?",
    source: SOURCES.includes(c.source) ? c.source : "Autre site",
    appareil: c.appareil === "téléphone" ? "téléphone" : "ordinateur",
    pays: nomPays(req.cf?.country) || "Inconnu",
    debut,
    vu: maintenant,
  });
  return new Response(null, { status: 204 });
}

async function etat(env) {
  const st = magasin(env, "presence"), maintenant = Date.now();
  await st.supprimerVusAvant(maintenant - GARDE_MS);   // ménage
  const jour = (await st.tout()).map((f) => f.valeur).filter((v) => v && maintenant - v.vu <= GARDE_MS);
  const enDirect = jour.filter((v) => !v.parti && maintenant - v.vu <= ACTIF_MS)
    .map((v) => ({ page: v.page, source: v.source, appareil: v.appareil, pays: v.pays, depuisSecondes: Math.round((maintenant - v.debut) / 1000) }))
    .sort((a, b) => b.depuisSecondes - a.depuisSecondes);
  const compter = (liste, cle) => Object.entries(liste.reduce((o, x) => ((o[x[cle]] = (o[x[cle]] || 0) + 1), o), {})).sort((a, b) => b[1] - a[1]);
  return Response.json({
    enDirect: enDirect.length,
    visiteurs: enDirect,
    dernieres24h: { visites: jour.length, parSource: compter(jour, "source"), parPays: compter(jour, "pays") },
    misAJour: new Date(maintenant).toISOString(),
  }, { headers: { "Cache-Control": "no-store" } });
}

async function effacer(req, env) {
  const url = new URL(req.url), st = magasin(env, "presence");
  const id = (url.searchParams.get("id") || "").toLowerCase();
  if (id) {
    if (!UUID.test(id)) return Response.json({ erreur: "Identifiant invalide." }, { status: 400 });
    await st.supprimer(id);
    return Response.json({ efface: 1 });
  }
  if (url.searchParams.get("tout") !== "oui") return Response.json({ erreur: "Précisez ?id=… pour une visite, ou ?tout=oui pour tout remettre à zéro." }, { status: 400 });
  return Response.json({ efface: await st.vider() });
}

export async function onRequest({ request: req, env }) {
  try {
    if (req.method === "POST") return await signal(req, env);
    if (req.method === "GET") return (await refuserSiNonAutorise(req, env)) || (await etat(env));
    if (req.method === "DELETE") return (await refuserSiNonAutorise(req, env)) || (await effacer(req, env));
    return Response.json({ erreur: "Méthode non autorisée." }, { status: 405, headers: { Allow: "GET, POST, DELETE" } });
  } catch (e) {
    console.error(e);
    return Response.json({ erreur: "Erreur du serveur : " + e.message }, { status: 500 });
  }
}
