import type { NextConfig } from "next";

/**
 * En-têtes de sécurité, posés sur toutes les réponses.
 *
 * - CSP : tout vient de l'application elle-même (aucun CDN, aucune API
 *   tierce) ; `unsafe-inline` reste nécessaire aux scripts d'hydratation de
 *   Next sans nonce, `unsafe-eval` seulement en développement (rechargement
 *   à chaud). `blob:` et `wasm-unsafe-eval` servent à la lecture de
 *   documents dans le navigateur (OCR local), sans rien télécharger ailleurs.
 * - `frame-ancestors 'self'` / `X-Frame-Options` : l'application peut
 *   s'afficher elle-même en cadre (aperçu des PDF), personne d'autre.
 * - `Permissions-Policy` : la caméra est permise à l'application seule
 *   (scanner de pièces), le micro aussi (dictée à l'assistant) ; la position jamais.
 */
const dev = process.env.NODE_ENV !== "production";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-src 'self' blob:",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const entetes = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:chemin*", headers: entetes }];
  },
};

export default nextConfig;
