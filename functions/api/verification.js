// POST /api/verification : reçoit directement une demande « Faire vérifier mon véhicule » envoyée par la page.
// Version Cloudflare Pages Functions de netlify/functions/api-verification.mjs (stockage D1 au lieu de Netlify Blobs).
// La référence « ref » évite les doublons avec l'envoi du formulaire (functions/verification/merci/index.js).
import { traiterDemande } from "../../douane/demandes.js";
import { magasin } from "../../cloudflare/stockage.js";
import { completerNumero } from "../../cloudflare/telephone.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHAMPS = ["ref", "bot-field", "nom", "whatsapp", "email", "pays_destination", "pays_achat", "lien_annonce", "vehicule", "annee", "type", "prix", "message", "consentement"];

export async function onRequest({ request: req, env }) {
  if (req.method !== "POST") return Response.json({ erreur: "Méthode non autorisée. Utiliser POST." }, { status: 405, headers: { Allow: "POST" } });
  const brut = await req.text();
  if (brut.length > 20000) return Response.json({ erreur: "Demande trop longue." }, { status: 413 });
  let recu;
  try {
    recu = JSON.parse(brut);
  } catch {
    return Response.json({ erreur: "Format invalide." }, { status: 400 });
  }
  if (!recu || typeof recu !== "object" || Array.isArray(recu)) return Response.json({ erreur: "Format invalide." }, { status: 400 });
  const data = Object.fromEntries(CHAMPS.map((c) => [c, typeof recu[c] === "string" ? recu[c] : ""]));
  // Piège anti-robots : un humain ne remplit jamais ce champ caché.
  if (data["bot-field"]) return new Response(null, { status: 204 });
  if (!UUID.test(data.ref)) return Response.json({ erreur: "Référence manquante." }, { status: 400 });
  if (!data.nom.trim() || !data.whatsapp.trim() || !data.vehicule.trim() || data.consentement !== "oui") {
    return Response.json({ erreur: "Champs obligatoires manquants." }, { status: 400 });
  }
  const fiche = completerNumero(traiterDemande(data, { id: data.ref.toLowerCase(), recueLe: new Date().toISOString() }));
  fiche.source = "page";
  try {
    const nouveau = await magasin(env, "demandes").setSiNouveau(fiche.id, fiche);
    return Response.json({ enregistre: true, deja: !nouveau, ref: fiche.id }, { status: nouveau ? 201 : 200 });
  } catch (e) {
    console.error(e);
    return Response.json({ erreur: "Erreur du serveur : " + e.message }, { status: 500 });
  }
}
