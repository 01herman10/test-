// API privée de suivi des demandes. Clé : secret Cloudflare ADMIN_CLE,
// envoyée dans l'en-tête « Authorization: Bearer <clé> ».
// Version Cloudflare Pages Functions de netlify/functions/api-demandes.mjs (stockage D1 au lieu de Netlify Blobs).
//   GET   /api/demandes               liste des fiches (les plus récentes d'abord)
//   GET   /api/demandes/:id           une fiche, avec le message et le lien WhatsApp
//   PATCH /api/demandes/:id           { "statut": "...", "notes": "..." }
//   GET   /api/demandes/:id/rapport   rapport HTML prêt à imprimer en PDF
//   DELETE /api/demandes/:id          supprimer une fiche (test, spam)
import { refuserSiNonAutorise } from "../../../cloudflare/acces.js";
import { magasin } from "../../../cloudflare/stockage.js";
import { STATUTS, messageWhatsApp, lienWhatsApp, rapportHTML } from "../../../douane/demandes.js";
import { PAYS } from "../../../douane/regles.js";

async function trouver(st, id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const fiche = await st.get(id.toLowerCase());
  return fiche ? { cle: id.toLowerCase(), fiche } : null;
}

const enrichir = (f) => ({ ...f, paysNom: PAYS[f.paysDestination]?.nom || f.paysDestination, statutLibelle: STATUTS[f.statut] || f.statut, messageWhatsApp: messageWhatsApp(f), lienWhatsApp: lienWhatsApp(f) });

export async function onRequest({ request: req, env, params }) {
  const refus = await refuserSiNonAutorise(req, env);
  if (refus) return refus;

  const segments = Array.isArray(params.chemin) ? params.chemin : params.chemin ? [params.chemin] : [];
  if (segments.length > 2) return Response.json({ erreur: "Adresse inconnue." }, { status: 404 });
  const [id, action] = segments;
  if (req.method === "POST" || req.method === "PUT") return Response.json({ erreur: "Méthode non autorisée." }, { status: 405, headers: { Allow: "GET, PATCH, DELETE" } });
  if (action && action !== "rapport") return Response.json({ erreur: "Action inconnue : " + action + "." }, { status: 404 });
  if (!id && req.method !== "GET") return Response.json({ erreur: "Méthode non autorisée sur la liste." }, { status: 405, headers: { Allow: "GET" } });
  try {
    const st = magasin(env, "demandes");
    if (!id) {
      const fiches = (await st.tout()).map((f) => f.valeur).filter(Boolean);
      fiches.sort((a, b) => String(b.recueLe).localeCompare(String(a.recueLe)));
      return Response.json({ total: fiches.length, statuts: STATUTS, demandes: fiches.map(enrichir) });
    }
    const trouve = await trouver(st, id);
    if (!trouve) return Response.json({ erreur: "Demande introuvable." }, { status: 404 });

    if (action === "rapport") {
      return new Response(rapportHTML(trouve.fiche), { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    if (req.method === "DELETE") {
      await st.supprimer(trouve.cle);
      return Response.json({ supprime: id });
    }
    if (req.method === "PATCH") {
      const corps = await req.json().catch(() => ({}));
      if (corps.statut !== undefined && !STATUTS[corps.statut]) return Response.json({ erreur: "Statut inconnu.", statuts: STATUTS }, { status: 400 });
      const fiche = { ...trouve.fiche };
      if (corps.statut !== undefined) fiche.statut = corps.statut;
      if (corps.notes !== undefined) fiche.notes = String(corps.notes).slice(0, 4000);
      fiche.modifieLe = new Date().toISOString();
      await st.set(trouve.cle, fiche);
      return Response.json(enrichir(fiche));
    }
    return Response.json(enrichir(trouve.fiche));
  } catch (e) {
    console.error(e);
    return Response.json({ erreur: "Erreur du serveur : " + e.message }, { status: 500 });
  }
}
