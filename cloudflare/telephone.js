// Numéros WhatsApp : mise au format international et contrôle de validité, avec libphonenumber-js
// (MIT, https://github.com/catamphetamine/libphonenumber-js, version fixée dans package.json).
// Utilisé seulement par les fonctions Cloudflare : la bibliothèque ne pèse rien pour les visiteurs du site.
import { parsePhoneNumberFromString } from "libphonenumber-js/min";

/**
 * Renvoie { e164, valide } : e164 = "+22507…" si le numéro est lisible (sinon ""),
 * valide = true si le numéro existe dans le plan de numérotation du pays.
 * paysParDefaut (ex. "CI") sert quand le client a oublié l'indicatif.
 */
export function analyserNumero(texte, paysParDefaut) {
  const pays = /^[A-Z]{2}$/.test(String(paysParDefaut || "")) ? paysParDefaut : undefined;
  try {
    const n = parsePhoneNumberFromString(String(texte || "").replace(/^00/, "+"), pays);
    if (!n) return { e164: "", valide: false };
    return { e164: n.number, valide: n.isValid() };
  } catch {
    return { e164: "", valide: false };
  }
}

/** Complète la fiche d'une demande avec le numéro au format international et un signal s'il semble faux. */
export function completerNumero(fiche) {
  const { e164, valide } = analyserNumero(fiche.client.whatsapp, fiche.paysDestination);
  fiche.client.whatsappInternational = e164;
  fiche.client.whatsappValide = valide;
  if (!valide) fiche.remarque = [fiche.remarque, "Numéro WhatsApp à vérifier : il ne correspond à aucun numéro valide."].filter(Boolean).join(" ");
  return fiche;
}
