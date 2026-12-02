// GET /api/auth : début de la connexion GitHub de l'espace admin (Decap CMS), à la place du service OAuth de Netlify.
// Réglages : variable GITHUB_CLIENT_ID (wrangler.toml, public) et secret GITHUB_CLIENT_SECRET (Cloudflare, jamais dans le code).
// Le jeton GitHub demandé est limité aux dépôts publics (public_repo) : le dépôt du site est public.
export async function onRequestGet({ request, env }) {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return new Response("La connexion GitHub de l'espace admin n'est pas encore réglée sur Cloudflare.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const origine = new URL(request.url).origin;
  const etat = crypto.randomUUID();
  const github = new URL("https://github.com/login/oauth/authorize");
  github.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
  github.searchParams.set("redirect_uri", origine + "/api/callback");
  github.searchParams.set("scope", "public_repo");
  github.searchParams.set("state", etat);
  return new Response(null, {
    status: 302,
    headers: {
      Location: github.toString(),
      // L'état aléatoire, gardé 10 minutes, prouve au retour que la connexion a bien commencé ici.
      "Set-Cookie": `admin_oauth=${etat}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      "Cache-Control": "no-store",
    },
  });
}
