import { test } from "node:test";
import assert from "node:assert/strict";
import { EUR, PAYS, estimer } from "../douane/regles.js";
import { DEVISES, CODES_DEVISES, MONNAIES_PAYS, monnaieDuPays, tauxParEuro, convertir, montantsPourEstimation, symbole } from "../douane/monnaies.js";

test("chaque pays a sa monnaie par défaut et ses monnaies courantes, toutes proposées", () => {
  assert.deepEqual(Object.keys(MONNAIES_PAYS).sort(), Object.keys(PAYS).sort());
  for (const [pays, m] of Object.entries(MONNAIES_PAYS)) {
    assert.ok(CODES_DEVISES.includes(m.locale), pays);
    assert.equal(m.courantes[0], m.locale, pays + " : la monnaie du pays vient en premier");
    for (const c of m.courantes) assert.ok(CODES_DEVISES.includes(c), pays + " " + c);
  }
  assert.equal(monnaieDuPays("CI"), "XOF");
  assert.equal(monnaieDuPays("??"), "XOF");
});

const DU_JOUR = { USD: 1.086, NGN: 1480.14, GHS: 12.95, MAD: 10.96, CNY: 7.238, AED: 3.989 };

test("les 9 monnaies demandées, francs CFA et euro à taux fixe", () => {
  assert.deepEqual(CODES_DEVISES, ["XOF", "XAF", "EUR", "USD", "NGN", "GHS", "MAD", "CNY", "AED"]);
  const fixes = tauxParEuro({});
  assert.deepEqual(fixes, { XOF: EUR, XAF: EUR, EUR: 1 });
  assert.equal(EUR, 655.957);
  for (const d of DEVISES) assert.ok(symbole(d.code));
});

test("taux du jour : valeurs absurdes ou manquantes refusées", () => {
  const t = tauxParEuro({ ...DU_JOUR, USD: 9999, NGN: "abc", CNY: -1 });
  assert.equal(t.USD, undefined);
  assert.equal(t.NGN, undefined);
  assert.equal(t.CNY, undefined);
  assert.equal(t.GHS, 12.95);
  // Une source ne peut pas modifier un taux fixe légal.
  assert.equal(tauxParEuro({ XOF: 700, EUR: 2 }).XOF, EUR);
});

test("conversions", () => {
  const t = tauxParEuro(DU_JOUR);
  assert.equal(convertir(100, "EUR", "XOF", t), 65595.7);
  assert.equal(convertir(5000, "XOF", "XAF", t), 5000);
  assert.ok(Math.abs(convertir(1086, "USD", "EUR", t) - 1000) < 1e-9);
  assert.equal(convertir(10, "USD", "NGN", tauxParEuro({})), null);
});

test("estimation : francs CFA et euros identiques à avant, autres monnaies converties en euros", () => {
  const t = tauxParEuro(DU_JOUR);
  const base = { pays: "CI", type: "voiture", annee: 2021, anneeReference: 2026 };
  const enEur = estimer({ ...base, ...montantsPourEstimation({ prix: 5000, fret: 400, assurance: 100 }, "EUR", t) });
  assert.equal(enEur.total, estimer({ ...base, prix: 5000, fret: 400, assurance: 100, devise: "EUR" }).total);
  const enXaf = estimer({ ...base, ...montantsPourEstimation({ prix: 3000000 }, "XAF", t) });
  assert.equal(enXaf.cif, 3000000);
  const enUsd = estimer({ ...base, ...montantsPourEstimation({ prix: 5430, fret: 434.4, assurance: 108.6 }, "USD", t) });
  assert.equal(enUsd.cif, enEur.cif);
  assert.throws(() => montantsPourEstimation({ prix: 1 }, "NGN", tauxParEuro({})), /indisponible/);
});
