// Langues du site, avec i18next (MIT, https://github.com/i18next/i18next, fichier dans lib/i18next/).
//
// AJOUTER UNE LANGUE :
//   1. copier i18n/fr.json en i18n/<code>.json (code à 2 lettres, ex. « ha » pour le haoussa) et traduire les textes ;
//   2. ajouter une ligne dans LANGUES ci-dessous (dir: "rtl" pour une écriture de droite à gauche) ;
//   3. lancer « npm test » : le test vérifie qu'aucun texte ne manque.
//
// Dans les pages : data-i18n="cle" remplace le texte d'un élément, data-i18n-attr="placeholder:cle;aria-label:cle"
// remplace des attributs, et <select data-langues> devient le sélecteur de langue. Les textes sont insérés comme texte
// (jamais comme HTML), donc une traduction ne peut pas injecter de code dans la page.
import i18next from "../lib/i18next/i18next.js";

export const LANGUES = [
  { code: "fr", nom: "Français", dir: "ltr" },
  { code: "en", nom: "English", dir: "ltr" },
  { code: "pt", nom: "Português", dir: "ltr" },
  { code: "ar", nom: "العربية", dir: "rtl", police: "IBM+Plex+Sans+Arabic:wght@400;500;600;700" },
  { code: "sw", nom: "Kiswahili", dir: "ltr" },
];
export const LANGUE_PAR_DEFAUT = "fr";

const DOSSIER = new URL("./", import.meta.url);
const MEMOIRE = "douane-langue";
const codes = () => LANGUES.map((l) => l.code);

function lireMemoire() { try { return localStorage.getItem(MEMOIRE); } catch { return null; } }
function ecrireMemoire(v) { try { localStorage.setItem(MEMOIRE, v); } catch { /* navigation privée : sans mémoire */ } }

/** Langue choisie : ?lang=… dans l'adresse, sinon le dernier choix, sinon la langue du navigateur, sinon le français. */
export function langueDemandee() {
  const q = new URLSearchParams(location.search).get("lang");
  if (codes().includes(q)) return q;
  const m = lireMemoire();
  if (codes().includes(m)) return m;
  for (const n of navigator.languages || [navigator.language]) {
    const c = String(n || "").slice(0, 2).toLowerCase();
    if (codes().includes(c)) return c;
  }
  return LANGUE_PAR_DEFAUT;
}

async function charger(code) {
  if (i18next.hasResourceBundle(code, "translation")) return;
  const r = await fetch(new URL(code + ".json", DOSSIER));
  if (!r.ok) throw new Error("Textes introuvables pour la langue " + code);
  i18next.addResourceBundle(code, "translation", await r.json());
}

export const t = (cle, options) => i18next.t(cle, options);
export const langue = () => i18next.resolvedLanguage || i18next.language || LANGUE_PAR_DEFAUT;
export const infosLangue = () => LANGUES.find((l) => l.code === langue()) || LANGUES[0];
/** Locale des nombres : chiffres occidentaux aussi en arabe, plus lisibles pour des montants. */
export const localeNombres = () => (langue() === "ar" ? "ar-u-nu-latn" : langue());

function police(famille) {
  if (!famille || document.getElementById("police-langue")) return;
  const l = document.createElement("link");
  l.id = "police-langue";
  l.rel = "stylesheet";
  l.href = "https://fonts.googleapis.com/css2?family=" + famille + "&display=swap";
  document.head.appendChild(l);
}

/** Traduit les éléments marqués de la page et règle la langue et le sens d'écriture du document. */
export function appliquer(racine = document) {
  racine.querySelectorAll("[data-i18n]").forEach((el) => {
    if (i18next.exists(el.dataset.i18n)) el.textContent = t(el.dataset.i18n);
  });
  racine.querySelectorAll("[data-i18n-attr]").forEach((el) => {
    for (const paire of el.dataset.i18nAttr.split(";")) {
      const [attr, cle] = paire.split(":").map((s) => s && s.trim());
      if (attr && cle && i18next.exists(cle)) el.setAttribute(attr, t(cle));
    }
  });
  const l = infosLangue();
  document.documentElement.lang = l.code;
  document.documentElement.dir = l.dir;
  police(l.police);
  document.querySelectorAll("select[data-langues]").forEach((s) => { s.value = l.code; });
}

function installerSelecteurs() {
  document.querySelectorAll("select[data-langues]").forEach((s) => {
    if (!s.options.length) {
      for (const l of LANGUES) {
        const o = new Option(l.nom, l.code);
        o.lang = l.code;
        o.dir = l.dir;
        s.add(o);
      }
    }
    s.value = langue();
    s.addEventListener("change", () => changerLangue(s.value));
  });
}

/** Change de langue sans recharger la page ; la page reçoit l'événement « langue » pour mettre à jour ses calculs. */
export async function changerLangue(code) {
  if (!codes().includes(code)) return;
  await charger(code);
  await i18next.changeLanguage(code);
  ecrireMemoire(code);
  const url = new URL(location.href);
  if (url.searchParams.has("lang")) { url.searchParams.set("lang", code); history.replaceState(null, "", url); }
  appliquer();
  document.dispatchEvent(new CustomEvent("langue", { detail: code }));
}

/** À appeler une fois au chargement de chaque page. */
export async function demarrerLangue() {
  const code = langueDemandee();
  // Un lien avec ?lang=… fixe la langue pour la suite de la visite.
  if (new URLSearchParams(location.search).get("lang") === code) ecrireMemoire(code);
  await i18next.init({ lng: code, fallbackLng: LANGUE_PAR_DEFAUT, resources: {}, interpolation: { escapeValue: false } });
  try {
    await charger(LANGUE_PAR_DEFAUT);
    if (code !== LANGUE_PAR_DEFAUT) await charger(code);
    await i18next.changeLanguage(code);
  } catch (e) {
    console.warn(e.message);
  }
  installerSelecteurs();
  appliquer();
  return i18next;
}
