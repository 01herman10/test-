// Monnaies proposées par le calculateur et conversions entre elles.
// Module pur (sans réseau) : utilisé par le navigateur, par les fonctions Cloudflare et par les tests.
// Les francs CFA (XOF et XAF) et l'euro ont un taux fixe légal ; les autres monnaies utilisent le taux du jour.
import { EUR } from "./regles.js";

/** Monnaies du sélecteur, dans l'ordre d'affichage. fixe : unités pour 1 € quand le taux est fixé par la loi. */
export const DEVISES = [
  { code: "XOF", symbole: "FCFA", fixe: EUR },
  { code: "XAF", symbole: "FCFA (XAF)", fixe: EUR },
  { code: "EUR", symbole: "€", fixe: 1 },
  { code: "USD", symbole: "US$" },
  { code: "NGN", symbole: "₦" },
  { code: "GHS", symbole: "GH₵" },
  { code: "MAD", symbole: "MAD" },
  { code: "CNY", symbole: "CN¥" },
  { code: "AED", symbole: "AED" },
];

export const CODES_DEVISES = DEVISES.map((d) => d.code);

/**
 * Monnaies par pays d'arrivée (recherche du 2 décembre 2026, voir README) :
 *   locale    = monnaie du pays, choisie par défaut dans le calculateur ;
 *   courantes = monnaies souvent utilisées pour acheter et importer un véhicule vers ce pays,
 *               affichées en tête du sélecteur.
 * Les 8 pays de l'UEMOA ont la même monnaie, le franc CFA de l'Ouest (XOF). L'euro (Europe) et le dollar
 * (États-Unis, Dubaï, Asie) sont courants partout ; le naira compte au Bénin et au Niger, liés au commerce
 * de véhicules d'occasion avec le Nigeria.
 */
export const MONNAIES_PAYS = {
  BJ: { locale: "XOF", courantes: ["XOF", "EUR", "USD", "NGN"] },
  BF: { locale: "XOF", courantes: ["XOF", "EUR", "USD"] },
  CI: { locale: "XOF", courantes: ["XOF", "EUR", "USD"] },
  GW: { locale: "XOF", courantes: ["XOF", "EUR", "USD"] },
  ML: { locale: "XOF", courantes: ["XOF", "EUR", "USD"] },
  NE: { locale: "XOF", courantes: ["XOF", "EUR", "USD", "NGN"] },
  SN: { locale: "XOF", courantes: ["XOF", "EUR", "USD"] },
  TG: { locale: "XOF", courantes: ["XOF", "EUR", "USD"] },
};

/** Monnaie par défaut d'un pays (franc CFA de l'Ouest si le pays est inconnu). */
export const monnaieDuPays = (code) => MONNAIES_PAYS[code]?.locale || "XOF";
/** Monnaies dont le taux change chaque jour (à récupérer auprès d'une source de taux). */
export const DEVISES_VARIABLES = DEVISES.filter((d) => !d.fixe).map((d) => d.code);

// Bornes larges de vraisemblance (unités pour 1 €) : un taux hors de ces bornes est refusé,
// pour qu'une source en panne ou piratée ne puisse pas fausser les calculs.
export const BORNES = { USD: [0.3, 3], NGN: [50, 50000], GHS: [1, 500], MAD: [3, 50], CNY: [2, 30], AED: [1, 15] };

export function symbole(code) {
  return DEVISES.find((d) => d.code === code)?.symbole || code;
}

/** Table « unités pour 1 € » : taux fixes + taux du jour valides. Une monnaie sans taux valide est absente. */
export function tauxParEuro(tauxDuJour = {}) {
  const t = {};
  for (const d of DEVISES) {
    const v = d.fixe ?? Number(tauxDuJour[d.code]);
    const [min, max] = BORNES[d.code] || [0, Infinity];
    if (Number.isFinite(v) && v > 0 && v >= min && v <= max) t[d.code] = v;
  }
  return t;
}

/** Convertit un montant d'une monnaie à une autre ; null si un des deux taux manque. XOF et XAF sont à parité. */
export function convertir(montant, de, vers, taux) {
  if (de === vers) return montant;
  const a = taux[de], b = taux[vers];
  if (!a || !b) return null;
  return (montant / a) * b;
}

/**
 * Prépare les montants pour estimer() de regles.js, qui accepte l'euro ou le franc CFA :
 * francs CFA (XOF ou XAF, à parité) tels quels, euros tels quels, autres monnaies converties en euros.
 */
export function montantsPourEstimation({ prix = 0, fret = 0, assurance = 0 }, devise, taux) {
  if (devise === "XOF" || devise === "XAF") return { prix, fret, assurance, devise: "XOF" };
  if (devise === "EUR") return { prix, fret, assurance, devise: "EUR" };
  const r = taux[devise];
  if (!r) throw new Error(`Taux du jour indisponible pour ${devise}.`);
  return { prix: prix / r, fret: fret / r, assurance: assurance / r, devise: "EUR" };
}
