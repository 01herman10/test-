// Taux de change du jour (unités pour 1 €), gardés 6 h dans la base D1 pour ne pas interroger les sources à chaque visite.
// Sources gratuites, sans clé :
//   1. fawazahmed0/exchange-api — https://github.com/fawazahmed0/exchange-api — données dans le domaine public (CC0-1.0),
//      publiées chaque jour sur deux miroirs (jsDelivr et Cloudflare Pages).
//   2. Secours : ExchangeRate-API, accès libre — https://www.exchangerate-api.com (attribution demandée, faite sur la page).
// Le taux légal 1 € = 655,957 FCFA (XOF et XAF) ne vient jamais d'une source : il est fixe (douane/regles.js).
import { EUR } from "../douane/regles.js";
import { DEVISES_VARIABLES, tauxParEuro } from "../douane/monnaies.js";
import { magasin } from "./stockage.js";

const DUREE_MS = 6 * 3600 * 1000;
const fawaz = (j) => ({ date: j?.date, taux: j?.eur || {}, xof: j?.eur?.xof });
const SOURCES = [
  { nom: "fawazahmed0/exchange-api", lien: "https://github.com/fawazahmed0/exchange-api", url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.min.json", lire: fawaz },
  { nom: "fawazahmed0/exchange-api", lien: "https://github.com/fawazahmed0/exchange-api", url: "https://latest.currency-api.pages.dev/v1/currencies/eur.min.json", lire: fawaz },
  {
    nom: "ExchangeRate-API", lien: "https://www.exchangerate-api.com", url: "https://open.er-api.com/v6/latest/EUR",
    lire: (j) => j?.result === "success" ? { date: new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10), taux: j.rates || {}, xof: j.rates?.XOF } : null,
  },
];

/** Garde les 6 monnaies variables si elles sont toutes présentes et vraisemblables ; sinon null. */
export function validerTaux(brut) {
  if (!brut || !/^\d{4}-\d{2}-\d{2}$/.test(String(brut.date || ""))) return null;
  // Contrôle de cohérence : la source doit connaître le taux légal du franc CFA.
  if (brut.xof !== undefined && Math.abs(Number(brut.xof) - EUR) > 0.5) return null;
  const lus = {};
  for (const code of DEVISES_VARIABLES) lus[code] = brut.taux[code] ?? brut.taux[code.toLowerCase()];
  const valides = tauxParEuro(lus);
  const taux = {};
  for (const code of DEVISES_VARIABLES) {
    if (!valides[code]) return null;
    taux[code] = Math.round(valides[code] * 1e6) / 1e6;
  }
  return { date: brut.date, taux };
}

/** Taux du jour : depuis la base si récents, sinon depuis les sources ; null si rien n'est disponible. */
export async function tauxDuJour(env, { lireSource = (url) => fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(6000) }) } = {}) {
  const st = env.DB ? magasin(env, "taux") : null;
  const garde = st ? await st.get("EUR").catch(() => null) : null;
  if (garde && Date.now() - garde.recupereLe < DUREE_MS) return garde;
  for (const s of SOURCES) {
    try {
      const r = await lireSource(s.url);
      if (!r.ok) continue;
      const v = validerTaux(s.lire(await r.json()));
      if (!v) continue;
      const fiche = { base: "EUR", date: v.date, taux: v.taux, source: s.nom, lienSource: s.lien, recupereLe: Date.now() };
      if (st) await st.set("EUR", fiche).catch((e) => console.error(e));
      return fiche;
    } catch (e) {
      console.error("Source de taux en échec : " + s.url + " — " + e.message);
    }
  }
  // Toutes les sources sont en panne : on garde les derniers taux connus, signalés comme anciens.
  return garde ? { ...garde, ancien: true } : null;
}
