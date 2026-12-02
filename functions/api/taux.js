// GET /api/taux : taux de change utilisés par le calculateur (unités pour 1 €), avec leur date et leur source.
import { EUR } from "../../douane/regles.js";
import { tauxDuJour } from "../../cloudflare/taux.js";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };

export async function onRequest({ request: req, env }) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "GET") return Response.json({ erreur: "Méthode non autorisée. Utiliser GET." }, { status: 405, headers: { ...CORS, Allow: "GET, OPTIONS" } });
  const t = await tauxDuJour(env).catch((e) => (console.error(e), null));
  return Response.json(
    {
      base: "EUR",
      fixes: { EUR: 1, XOF: EUR, XAF: EUR },
      noteFixes: "1 € = 655,957 FCFA (XOF et XAF) : taux fixe légal.",
      disponible: !!t,
      taux: t ? t.taux : {},
      date: t ? t.date : null,
      source: t ? t.source : null,
      lienSource: t ? t.lienSource : null,
      ancien: !!(t && t.ancien),
    },
    { headers: { ...CORS, "Cache-Control": "public, max-age=1800" } }
  );
}
