// Stockage Cloudflare D1 (remplace Netlify Blobs) : une table par magasin, chaque fiche rangée en JSON.
// La base est reliée au projet sous le nom « DB » (voir wrangler.toml) ; tables créées par cloudflare/schema.sql.

const TABLES = { demandes: "demandes", presence: "presence", taux: "taux" };

export function magasin(env, nom) {
  const table = TABLES[nom];
  if (!table) throw new Error("Magasin inconnu : " + nom);
  const db = env.DB;
  if (!db) throw new Error("La base D1 « DB » n'est pas reliée au projet Cloudflare.");
  return {
    async get(cle) {
      const r = await db.prepare(`SELECT fiche FROM ${table} WHERE cle = ?1`).bind(cle).first();
      return r ? JSON.parse(r.fiche) : null;
    },
    async set(cle, valeur) {
      await db.prepare(`INSERT INTO ${table} (cle, fiche) VALUES (?1, ?2) ON CONFLICT(cle) DO UPDATE SET fiche = excluded.fiche`)
        .bind(cle, JSON.stringify(valeur)).run();
    },
    /** Range la fiche seulement si la clé n'existe pas encore. Renvoie true si elle a été ajoutée. */
    async setSiNouveau(cle, valeur) {
      const r = await db.prepare(`INSERT OR IGNORE INTO ${table} (cle, fiche) VALUES (?1, ?2)`).bind(cle, JSON.stringify(valeur)).run();
      return (r.meta?.changes || 0) > 0;
    },
    async tout() {
      const { results } = await db.prepare(`SELECT cle, fiche FROM ${table}`).all();
      return results.map((r) => ({ cle: r.cle, valeur: JSON.parse(r.fiche) }));
    },
    async supprimer(cle) {
      await db.prepare(`DELETE FROM ${table} WHERE cle = ?1`).bind(cle).run();
    },
    async vider() {
      const r = await db.prepare(`DELETE FROM ${table}`).run();
      return r.meta?.changes || 0;
    },
    /** Efface les fiches dont le champ « vu » (millisecondes) est plus ancien que la limite. */
    async supprimerVusAvant(limiteMs) {
      await db.prepare(`DELETE FROM ${table} WHERE CAST(json_extract(fiche, '$.vu') AS INTEGER) < ?1`).bind(limiteMs).run();
    },
  };
}
