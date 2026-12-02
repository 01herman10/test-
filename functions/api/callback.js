// GET /api/callback : retour de GitHub après la connexion de l'espace admin.
// Échange le code contre un jeton puis le transmet à la fenêtre de l'espace admin, selon le protocole de Decap CMS
// (« authorizing:github » puis « authorization:github:success:{token} »), uniquement vers l'adresse de ce site.
const securiser = (valeur) => JSON.stringify(valeur).replace(/</g, "\\u003c");

function page(origine, statut, contenu) {
  const message = `authorization:github:${statut}:${JSON.stringify(contenu)}`;
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Connexion</title></head>
<body style="font-family:system-ui,sans-serif;padding:24px"><p>${statut === "success" ? "Connexion réussie, retour à l'espace admin…" : "La connexion a échoué. Fermez cette fenêtre et réessayez."}</p>
<script>
(function () {
  var origine = ${securiser(origine)}, message = ${securiser(message)};
  function recevoir(e) {
    if (e.origin !== origine || !window.opener) return;
    window.opener.postMessage(message, origine);
    window.removeEventListener("message", recevoir);
    setTimeout(function () { window.close(); }, 800);
  }
  window.addEventListener("message", recevoir);
  if (window.opener) window.opener.postMessage("authorizing:github", origine);
})();
</script></body></html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Set-Cookie": "admin_oauth=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
    },
  });
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const origine = url.origin;
  const code = url.searchParams.get("code");
  const etat = url.searchParams.get("state");
  const cookie = (request.headers.get("cookie") || "").match(/(?:^|;\s*)admin_oauth=([0-9a-f-]{36})/i)?.[1];
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return page(origine, "error", { message: "Connexion GitHub pas encore réglée." });
  if (!code || !etat || !cookie || etat !== cookie) return page(origine, "error", { message: "Connexion refusée : demande expirée ou invalide." });
  try {
    const r = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "douane-afrique-admin" },
      body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: origine + "/api/callback" }),
    });
    const j = await r.json();
    if (!j.access_token) return page(origine, "error", { message: "GitHub a refusé la connexion." });
    return page(origine, "success", { token: j.access_token, provider: "github" });
  } catch (e) {
    console.error(e);
    return page(origine, "error", { message: "GitHub ne répond pas." });
  }
}
