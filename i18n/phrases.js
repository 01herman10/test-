// Phrases du calculateur construites à partir des traductions (fonctions pures, testées dans tests/langues.test.js).
// En français, elles donnent exactement les mêmes phrases que douane/regles.js (utilisé par l'API).
import { PAYS } from "../douane/regles.js";

const majuscule = (s) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);

/** Phrase sur la limite d'âge, dans la langue de t. */
export function phraseAgeTraduite(est, t) {
  const code = est.pays.code;
  const a = est.age;
  const ans = (n) => t("age.ans", { count: n });
  const enPays = t(`pays.${code}.en`);
  const note = PAYS[code].note ? t(`pays.${code}.note`) : "";
  switch (a.statut) {
    case "neuf": return t("age.neuf");
    case "annee_manquante": return t("age.anneeManquante");
    case "refusee": return t("age.refusee", { age: ans(a.age), enPays: majuscule(enPays), limite: ans(a.limite), note });
    case "acceptee": return t("age.acceptee", { age: ans(a.age), enPays, limite: ans(a.limite), note });
    default: return t("age.inconnue", { age: ans(a.age), enPays });
  }
}

const DOCS = ["facture", "connaissement", "carteGrise", "identite", "fiscal", "declaration"];

/** Papiers à préparer, dans la langue de t (même ordre que documents() de regles.js). */
export function documentsTraduits(code, t) {
  const port = t(`pays.${code}.port`);
  const docs = DOCS.map((k) => [t(`docs.${k}.titre`), t(`docs.${k}.texte`, { port })]);
  if (PAYS[code].enclave) docs.splice(5, 0, [t("docs.transit.titre"), t("docs.transit.texte")]);
  return docs;
}
