// Remplace Netlify Forms et netlify/functions/demande-recue.mjs sur Cloudflare :
// le formulaire « verification » est envoyé (POST) à /verification/merci/. On range la demande
// (sans doublon grâce à « ref », que la page a peut-être déjà envoyée à /api/verification),
// puis on affiche la page de remerciement. Les visites normales (GET) reçoivent la page telle quelle.
import { traiterDemande } from "../../../douane/demandes.js";
import { magasin } from "../../../cloudflare/stockage.js";
import { completerNumero } from "../../../cloudflare/telephone.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHAMPS = ["ref", "bot-field", "nom", "whatsapp", "email", "pays_destination", "pays_achat", "lien_annonce", "vehicule", "annee", "type", "prix", "message", "consentement"];

const merci = (req) => Response.redirect(new URL("/verification/merci/", req.url).toString(), 303);

const echec = () => new Response(
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Envoi impossible</title></head>
<body style="font-family:system-ui,sans-serif;max-width:600px;margin:48px auto;padding:0 16px;line-height:1.5">
<h1>Votre demande n'a pas pu être enregistrée.</h1><p>Revenez en arrière et réessayez dans un instant.</p><p><a href="/verification/">Retour au formulaire</a></p></body></html>`,
  { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } }
);

export async function onRequestPost({ request: req, env }) {
  if (Number(req.headers.get("content-length") || 0) > 20000) return merci(req);
  let form;
  try { form = await req.formData(); } catch { return merci(req); }
  const data = Object.fromEntries(CHAMPS.map((c) => [c, typeof form.get(c) === "string" ? form.get(c) : ""]));
  // Piège anti-robots : un humain ne remplit jamais ce champ caché.
  if (data["bot-field"]) return merci(req);
  if (!data.nom.trim() || !data.whatsapp.trim() || !data.vehicule.trim() || data.consentement !== "oui") return merci(req);
  const id = UUID.test(data.ref) ? data.ref.toLowerCase() : crypto.randomUUID();
  const fiche = completerNumero(traiterDemande(data, { id, recueLe: new Date().toISOString() }));
  fiche.source = "formulaire";
  try {
    await magasin(env, "demandes").setSiNouveau(id, fiche);
  } catch (e) {
    console.error(e);
    return echec();
  }
  return merci(req);
}
