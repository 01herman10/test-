import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import i18next from "../lib/i18next/i18next.js";
import { LANGUES, LANGUE_PAR_DEFAUT } from "../i18n/i18n.js";
import { phraseAgeTraduite, documentsTraduits } from "../i18n/phrases.js";
import { PAYS, TYPES, estimer, phraseAge, documents } from "../douane/regles.js";

const fichier = (code) => new URL(`../i18n/${code}.json`, import.meta.url);
const textes = (code) => JSON.parse(readFileSync(fichier(code), "utf8"));
const PLURIEL = /_(zero|one|two|few|many|other)$/;

function aplatir(obj, prefixe = "", sortie = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const cle = prefixe ? prefixe + "." + k : k;
    if (v && typeof v === "object") aplatir(v, cle, sortie);
    else sortie[cle] = v;
  }
  return sortie;
}
const variables = (s) => new Set([...String(s).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]));

test("chaque langue déclarée a son fichier, le français est la langue par défaut", () => {
  assert.equal(LANGUE_PAR_DEFAUT, "fr");
  assert.deepEqual(LANGUES.map((l) => l.code), ["fr", "en", "pt", "ar", "sw"]);
  assert.equal(LANGUES.find((l) => l.code === "ar").dir, "rtl");
  for (const l of LANGUES) assert.ok(existsSync(fichier(l.code)), "fichier manquant : i18n/" + l.code + ".json");
});

test("aucun texte manquant, en trop ou vide, mêmes variables {{…}} qu'en français", () => {
  const fr = aplatir(textes("fr"));
  const base = (cles) => new Set(Object.keys(cles).map((k) => k.replace(PLURIEL, "")));
  for (const l of LANGUES) {
    const tr = aplatir(textes(l.code));
    assert.deepEqual([...base(tr)].sort(), [...base(fr)].sort(), "clés différentes pour " + l.code);
    for (const [cle, valeur] of Object.entries(tr)) {
      assert.ok(typeof valeur === "string" && valeur.trim(), `texte vide : ${l.code} ${cle}`);
      if (PLURIEL.test(cle)) continue; // les formes du pluriel peuvent écrire le nombre en toutes lettres
      assert.deepEqual([...variables(valeur)].sort(), [...variables(fr[cle])].sort(), `variables différentes : ${l.code} ${cle}`);
    }
  }
});

async function traducteur(code) {
  const i = i18next.createInstance();
  await i.init({ lng: code, fallbackLng: "fr", interpolation: { escapeValue: false }, resources: { fr: { translation: textes("fr") }, [code]: { translation: textes(code) } } });
  return i.t.bind(i);
}

test("en français, phrases d'âge et papiers identiques à douane/regles.js (utilisé par l'API)", async () => {
  const t = await traducteur("fr");
  const cas = [{ etat: "neuf", annee: 2020 }, { annee: null }, { annee: 2026 }, { annee: 2025 }, { annee: 2024 }, { annee: 2016 }, { annee: 2001 }];
  for (const pays of Object.keys(PAYS)) {
    for (const type of TYPES.map((x) => x.id)) {
      for (const c of cas) {
        const est = estimer({ pays, type, etat: c.etat || "occasion", annee: c.annee, prix: 1000, anneeReference: 2026 });
        assert.equal(phraseAgeTraduite(est, t), phraseAge(est), `${pays} ${type} ${JSON.stringify(c)}`);
      }
    }
    assert.deepEqual(documentsTraduits(pays, t), documents(PAYS[pays]));
  }
});

test("toutes les langues produisent une phrase et des papiers complets pour chaque pays", async () => {
  for (const l of LANGUES) {
    const t = await traducteur(l.code);
    for (const pays of Object.keys(PAYS)) {
      for (const annee of [null, 2025, 2001]) {
        const phrase = phraseAgeTraduite(estimer({ pays, type: "voiture", annee, prix: 1000, anneeReference: 2026 }), t);
        assert.ok(phrase && !/\{\{|undefined|null/.test(phrase), `${l.code} ${pays} ${annee} : ${phrase}`);
      }
      for (const [titre, texte] of documentsTraduits(pays, t)) assert.ok(titre && texte && !/\{\{|undefined/.test(titre + texte));
    }
  }
});
