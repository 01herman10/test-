// Contrôle de la clé d'accès de l'espace privé (secret Cloudflare ADMIN_CLE).
// Version Cloudflare de netlify/lib/acces.mjs : Web Crypto au lieu de node:crypto.

const empreinte = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s))));

/** Renvoie une réponse d'erreur (503 ou 401), ou null si la requête porte la bonne clé. */
export async function refuserSiNonAutorise(request, env) {
  const cle = env.ADMIN_CLE;
  if (!cle) return Response.json({ erreur: "ADMIN_CLE n'est pas configurée sur Cloudflare." }, { status: 503 });
  const recu = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (recu) {
    const [a, b] = await Promise.all([empreinte(recu), empreinte(cle)]);
    if (crypto.subtle.timingSafeEqual(a, b)) return null;
  }
  return Response.json({ erreur: "Clé d'accès manquante ou incorrecte." }, { status: 401 });
}
