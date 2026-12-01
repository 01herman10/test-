-- Tables de la base Cloudflare D1 « douane-afrique » (remplace les stockages Netlify Blobs « demandes » et « presence »).
-- À lancer une fois : npx wrangler d1 execute douane-afrique --remote --file cloudflare/schema.sql
CREATE TABLE IF NOT EXISTS demandes (cle TEXT PRIMARY KEY, fiche TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS presence (cle TEXT PRIMARY KEY, fiche TEXT NOT NULL);
