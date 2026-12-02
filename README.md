# Douane Afrique

Site statique publié sur Netlify (douane-afrique.netlify.app) : estimation des droits et taxes d'importation d'un véhicule dans les 8 pays de l'UEMOA.

| Page | Adresse | Ce qu'elle fait |
|---|---|---|
| Vitrine (page d'accueil) | `/` | Bandeau « Avant d'importer, pesez le vrai prix. », galerie de photos ; le bouton d'entrée fait pencher la balance du logo (~0,85 s) puis passe en douceur au calculateur (aucune animation si « réduire les animations » est activé). L'ancienne adresse `/vitrine/` y renvoie. |
| Calculateur de douane | `/calculateur/` | Droits et taxes d'un véhicule : Bénin, Burkina Faso, Côte d'Ivoire, Guinée-Bissau, Mali, Niger, Sénégal, Togo |
| Vérification avant achat | `/verification/` | Formulaire « Faire vérifier mon véhicule » (Netlify Forms) ; page de remerciement `/verification/merci/` |
| Espace admin | `/admin/` | Modifier l'accroche et les photos de la vitrine, sans toucher au code |

Les taux, les limites d'âge et les prélèvements sont indicatifs et doivent être vérifiés auprès des douanes ou d'un transitaire agréé. Les points à confirmer sont signalés dans le calculateur.

Les outils de création (vidéo IA, documents, tableur…) sont dans un projet séparé : le dépôt `boite-a-outils`.

## Demandes de vérification

Les demandes envoyées par le formulaire `/verification/` sont recueillies par Netlify Forms : **Netlify → projet douane-afrique → Forms → verification**. Pour être prévenu à chaque demande : **Forms → Form notifications → Add notification → Email notification**.

## API

Fonctions Netlify dans `netlify/functions/`. Les règles douanières (taux, limites d'âge, papiers) sont dans un seul fichier, `douane/regles.js`, utilisé à la fois par le calculateur et par l'API : un changement de taux s'applique partout.

| Adresse | Accès | Ce qu'elle fait |
|---|---|---|
| `GET /api` | Public | Description du back-end : toutes les adresses, paramètres et exemples |
| `GET /api/regles` | Public | Les 8 pays, les types de véhicules et les taux |
| `GET` ou `POST /api/estimation` | Public | Droits, taxes et limite d'âge. Paramètres : `pays`, `type`, `etat` (`occasion` ou `neuf`), `annee`, `prix`, `fret`, `assurance`, `devise` (`EUR` ou `XOF`) |
| `POST /api/verification` | Public (utilisé par la page) | Reçoit directement chaque demande et la range, même si le filtre anti-spam de Netlify la classe à tort ; piège anti-robots |
| Formulaire `verification` | Automatique | À chaque demande validée, `demande-recue` calcule l'estimation et range la fiche (stockage Netlify Blobs « demandes ») |
| `POST /api/presence` | Public (pages du site) | Signal anonyme de visite toutes les 30 s (`presence.js`) : pas de cookie, identifiant aléatoire limité à l'onglet ; robots et tests automatiques non comptés |
| `GET /api/presence` | Privé | Visiteurs en direct (page, pays, appareil, source) et total des dernières 24 h ; affiché en haut de `/suivi/` |
| `DELETE /api/presence?id=…` ou `?tout=oui` | Privé | Efface une visite (utilisé par les tests) ou remet les compteurs à zéro |
| `GET /api/demandes` | Privé | Liste des demandes, avec le message et le lien WhatsApp prêts |
| `GET /api/demandes/:id/rapport` | Privé | Rapport de vérification à imprimer en PDF |
| `PATCH /api/demandes/:id` | Privé | Changer le statut (`nouvelle`, `contactee`, `payee`, `rapport_envoye`, `abandonnee`) ou les notes |
| `DELETE /api/demandes/:id` | Privé | Supprimer une demande (test, spam) |

Les adresses privées demandent l'en-tête `Authorization: Bearer <clé>`, la clé étant la variable d'environnement Netlify `ADMIN_CLE`. La page **`/suivi/`** les utilise : c'est l'espace de suivi des demandes.

Exemple : `https://douane-afrique.netlify.app/api/estimation?pays=CI&type=voiture&annee=2021&prix=5000&fret=400&assurance=100&devise=EUR`

Tests : `npm test` (règles et traitement des demandes) ; campagnes complètes sur le site en ligne : `ADMIN_CLE=… node scripts/tester-api.mjs` (API) et `ADMIN_CLE=… node scripts/tester-app.mjs` (pages dans un vrai navigateur, Playwright requis). Les deux effacent leurs données de test, même en cas d'arrêt.

## Espace admin (vitrine)

L'espace admin enregistre les photos dans le dossier `photos/` et l'accroche, le texte et la liste des photos dans `photos/photos.json`, directement dans ce dépôt GitHub. Netlify republie alors le site tout seul.

La connexion se fait avec GitHub, grâce à l'application OAuth « Douane Afrique admin » installée dans Netlify (**Project configuration → Sécurité → OAuth**).

## Vérification automatique

À chaque envoi sur GitHub, l'action **Vérification du site** contrôle que tous les liens, images et scripts des pages existent (`scripts/verifier-liens.mjs`).

## Version Cloudflare Pages

Le même site peut être publié sur Cloudflare Pages, sans rien enlever de la version Netlify.

| Netlify | Cloudflare |
|---|---|
| `netlify/functions/*.mjs` | `functions/` (Pages Functions, mêmes adresses `/api/...`) |
| Netlify Blobs « demandes » et « presence » | Base D1 `douane-afrique` (tables dans `cloudflare/schema.sql`) |
| Netlify Forms + `demande-recue` | `functions/verification/merci/index.js` range la demande envoyée par le formulaire |
| Variable `ADMIN_CLE` | Secret `ADMIN_CLE` du projet Pages |
| Redirections de `netlify.toml` | `dist/_redirects`, créé par `scripts/construire-cloudflare.mjs` |
| Connexion GitHub de `/admin/` (OAuth Netlify) | `functions/api/auth.js` et `callback.js`, activés quand `GITHUB_CLIENT_ID` est rempli dans `wrangler.toml` (sinon `/admin/` renvoie vers Netlify) |

**Mise en ligne automatique (active)** : `.github/workflows/cloudflare.yml` lance les tests puis met le site en ligne à chaque envoi sur GitHub (branche `main` → adresse principale, autres branches → adresse d'essai `<branche>.douane-afrique.pages.dev`). Secrets GitHub réglés : `CLOUDFLARE_API_TOKEN` (jeton Cloudflare « GitHub mise en ligne ») et `CLOUDFLARE_ACCOUNT_ID`.
À la main : `npm run cf:deploy`. Les en-têtes de sécurité (`dist/_headers`) sont créés au même moment.
Sur Cloudflare, pas de notification e-mail automatique à chaque demande : consulter `/suivi/`.

## Langues

Français (par défaut), anglais, portugais, arabe (de droite à gauche) et swahili, avec un sélecteur en haut de chaque page publique. Les textes sont dans `i18n/<langue>.json` ; `i18n/i18n.js` explique comment **ajouter une langue** (un fichier + une ligne). `npm test` vérifie qu'aucun texte ne manque et qu'en français le calculateur donne mot pour mot les phrases de l'API. L'espace `/suivi/` et l'API restent en français. Les traductions ont été écrites avec soin mais doivent être relues par une personne de langue maternelle, surtout pour le vocabulaire douanier.

## Monnaies

Les montants peuvent être saisis en franc CFA de l'Ouest (XOF) ou du Centre (XAF), euro, dollar américain, naira, cedi, dirham marocain, yuan chinois ou dirham des Émirats. Les taxes sont calculées en FCFA, comme à la douane, puis **tout le résultat (chaque ligne, total, coût total) s'affiche dans la monnaie choisie**, avec un rappel du montant à payer en FCFA.

**Monnaie par défaut selon le pays** (`MONNAIES_PAYS` dans `douane/monnaies.js`) : les 8 pays de l'UEMOA ont la même monnaie, le franc CFA de l'Ouest (XOF), choisi par défaut. En tête du sélecteur, les monnaies courantes pour importer un véhicule vers le pays choisi : euro (véhicules d'Europe) et dollar (États-Unis, Dubaï, Asie) partout, plus le naira au Bénin et au Niger, dont le commerce de véhicules d'occasion est tourné vers le Nigeria ([étude sur les commerçants nigériens à Cotonou](https://www.researchgate.net/publication/31305490_Nigerien_Second-Hand_Car_Traders_in_Cotonou_A_Sociocultural_Analysis_of_Economic_Decision-Making), [Benin Institutional Diagnostic, ch. 8](https://edi.opml.co.uk/wpcms/wp-content/uploads/2019/08/08-ch8-Benin-Nigeria_new.pdf)). Si le visiteur choisit lui-même une monnaie, elle est gardée quand il change de pays.
- Taux fixe légal : 1 € = 655,957 FCFA (XOF et XAF, à parité), jamais pris d'une source extérieure.
- Autres monnaies : taux du jour récupérés par `GET /api/taux`, gardés 6 h dans la base D1, avec leur date affichée sous le sélecteur. Source principale [fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api) (domaine public, CC0-1.0), secours [ExchangeRate-API](https://www.exchangerate-api.com) (accès libre, attribution affichée). Un taux hors des bornes de `douane/monnaies.js` est refusé.
- `/api/estimation` accepte aussi ces monnaies (`devise=USD`, etc.).
- Sur Netlify, `/api/taux` n'existe pas : le calculateur y propose seulement le franc CFA et l'euro.

## Logiciels libres inclus

| Outil | Version | Licence | Emplacement |
|---|---|---|---|
| Swiper | 14.3.0 | MIT | `vitrine/lib/swiper/` |
| PhotoSwipe | 5.4.4 | MIT | `vitrine/lib/photoswipe/` |
| Decap CMS | 3.17.1 | MIT | chargé depuis unpkg.com par `admin/index.html` |
| [i18next](https://github.com/i18next/i18next) | 27.1.5 | MIT | `lib/i18next/` (un seul fichier, `dist/esm/i18next.js` du paquet npm, empreinte vérifiée) |
| [libphonenumber-js](https://github.com/catamphetamine/libphonenumber-js) | 1.13.16 | MIT | dépendance npm, utilisée seulement par les fonctions Cloudflare (`cloudflare/telephone.js`) |
| Wrangler | 4.164.0 | MIT ou Apache-2.0 | dépendance de développement (mise en ligne Cloudflare) |

Données : taux de change de [fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api) (CC0-1.0) et, en secours, de [ExchangeRate-API](https://www.exchangerate-api.com) (accès libre avec attribution). Police arabe IBM Plex Sans Arabic (SIL Open Font License), chargée depuis Google Fonts seulement en arabe.
