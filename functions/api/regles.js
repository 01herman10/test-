// GET /api/regles : pays, types de véhicules et taux utilisés par le calculateur.
// Version Cloudflare Pages Functions de netlify/functions/api-regles.mjs.
import { EUR, PAYS, TYPES, TAUX } from "../../douane/regles.js";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };

export async function onRequest({ request: req }) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "GET") return Response.json({ erreur: "Méthode non autorisée. Utiliser GET." }, { status: 405, headers: { ...CORS, Allow: "GET, OPTIONS" } });
  return Response.json(
    { euroEnFcfa: EUR, tauxCommuns: TAUX, pays: PAYS, types: TYPES },
    { headers: { ...CORS, "Cache-Control": "public, max-age=300" } }
  );
}
