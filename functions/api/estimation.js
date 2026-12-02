// GET ou POST /api/estimation : droits et taxes d'un véhicule et vérification de la limite d'âge.
// Version Cloudflare Pages Functions de netlify/functions/api-estimation.mjs.
// Paramètres : pays (BJ, BF, CI, GW, ML, NE, SN, TG), type (voiture, suv…), etat (occasion | neuf),
// annee, prix, fret, assurance, devise (XOF, XAF, EUR, USD, NGN, GHS, MAD, CNY, AED). Exemple :
// /api/estimation?pays=CI&type=voiture&annee=2021&prix=5000&fret=400&assurance=100&devise=EUR
// Hors francs CFA et euro, les montants sont convertis en euros au taux du jour (voir /api/taux).
import { estimer, phraseAge } from "../../douane/regles.js";
import { CODES_DEVISES, tauxParEuro, montantsPourEstimation } from "../../douane/monnaies.js";
import { tauxDuJour } from "../../cloudflare/taux.js";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };

function nombre(v, nom) {
  if (v === undefined || v === null || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[\s  ]/g, "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0) throw new Error(`Montant invalide pour ${nom} : ${v}`);
  return n;
}

export async function onRequest({ request: req, env }) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "GET" && req.method !== "POST") {
    return Response.json({ erreur: "Méthode non autorisée. Utiliser GET ou POST." }, { status: 405, headers: { ...CORS, Allow: "GET, POST, OPTIONS" } });
  }
  let p;
  try {
    p = req.method === "POST" ? await req.json() : Object.fromEntries(new URL(req.url).searchParams);
  } catch {
    return Response.json({ erreur: "Corps JSON invalide." }, { status: 400, headers: CORS });
  }
  if (!p || typeof p !== "object" || Array.isArray(p)) {
    return Response.json({ erreur: "Envoyer un objet JSON, par exemple { \"pays\": \"CI\", \"prix\": 5000 }." }, { status: 400, headers: CORS });
  }
  if (p.annee !== undefined && p.annee !== null && p.annee !== "" && !/^\d{4}$/.test(String(p.annee).trim())) {
    return Response.json({ erreur: `Année invalide : ${p.annee}. Utiliser 4 chiffres, par exemple 2021.` }, { status: 400, headers: CORS });
  }
  const devise = String(p.devise || "EUR").toUpperCase();
  if (!CODES_DEVISES.includes(devise)) {
    return Response.json({ erreur: `Devise inconnue : ${devise}. Monnaies possibles : ${CODES_DEVISES.join(", ")}.` }, { status: 400, headers: CORS });
  }
  try {
    let taux = tauxParEuro({}), conversion = null;
    if (!taux[devise]) {
      const duJour = await tauxDuJour(env).catch(() => null);
      taux = tauxParEuro(duJour ? duJour.taux : {});
      if (!taux[devise]) return Response.json({ erreur: `Taux du jour indisponible pour ${devise}. Réessayer plus tard, ou utiliser EUR ou XOF.` }, { status: 503, headers: CORS });
      conversion = { devise, unitesPourUnEuro: taux[devise], date: duJour.date, source: duJour.source, lienSource: duJour.lienSource };
    }
    const montants = montantsPourEstimation({ prix: nombre(p.prix, "prix"), fret: nombre(p.fret, "fret"), assurance: nombre(p.assurance, "assurance") }, devise, taux);
    const est = estimer({
      ...montants,
      pays: String(p.pays || "").toUpperCase(),
      type: String(p.type || "voiture").toLowerCase(),
      etat: p.etat === "neuf" ? "neuf" : "occasion",
      annee: p.annee === undefined || p.annee === "" ? null : parseInt(p.annee, 10),
    });
    return Response.json({ ...est, deviseSaisie: devise, conversion, phraseAge: phraseAge(est) }, { headers: CORS });
  } catch (e) {
    return Response.json({ erreur: e.message }, { status: 400, headers: CORS });
  }
}
