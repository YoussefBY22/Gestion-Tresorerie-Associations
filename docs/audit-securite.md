# Audit de sécurité — 23 décembre 2026

Audit et tests d'intrusion menés sur la version locale (Next.js 16.5.3, MongoDB, Auth.js v5),
depuis l'extérieur (requêtes sans session et avec un faux jeton) et à la lecture du code.

## Ce qui a été testé

| Attaque | Résultat |
| --- | --- |
| Pages et API sans session | Redirection vers `/login` (307) sur toutes les routes, sauf `/login`, `/mot-de-passe-oublie`, `/api/auth`, `/api/health` |
| Faux cookie de session (contourne le filtre d'entrée) | Refus par la route elle-même : 401 / 403, pages renvoyées vers la connexion |
| Téléchargement de pièces (`/api/documents/…`, `/api/tresorerie/…`) | Permission vérifiée sur chaque route (`aPermission`) |
| Actions serveur sans droit | Test automatique `tests/securite/actions-protegees.test.ts` : chaque action exportée vérifie une permission ; seules trois exceptions documentées (thème, déconnexion, récupération par code) |
| Force brute à la connexion | **Corrigé** : 8 essais par adresse et 30 par IP sur 15 min, puis message « Trop d'essais » (vérifié : bloqué au 9ᵉ essai) |
| Compte désactivé ou rétrogradé | **Corrigé** : les rôles étaient figés 12 h dans le jeton. Le compte est relu chaque minute ; désactivé, supprimé ou mot de passe changé → session close (vérifié) |
| Redirection ouverte après connexion | **Corrigé** : seul un chemin interne (`/…`) est accepté comme retour |
| Fichier déguisé (HTML ou SVG renommé en PDF ou image) | **Corrigé** : le type est lu dans les premiers octets (`%PDF-`, PNG, JPEG, WebP), plus dans la déclaration du navigateur |
| Intégration dans un site tiers (clickjacking), reniflage de type | **Corrigé** : en-têtes `Content-Security-Policy`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS en production ; `X-Powered-By` retiré |
| Chemins publics hérités de l'ERP (`/f/`, `/api/cron`, `/api/webhooks`) | **Retirés** du filtre d'entrée (aucune route n'existait derrière) |
| Injection de script (XSS) | Aucun `dangerouslySetInnerHTML` ; React échappe tout le texte |
| Injection NoSQL | Entrées validées par Zod et converties en chaînes avant requête |
| Mot de passe oublié | Codes de secours à usage unique (empreinte bcrypt), essais limités, réponse identique que le compte existe ou non, code consommé (vérifié : réutilisation refusée) |
| Dépendances (`npm audit`) | `@auth/core`, `mongodb`, `next` (critiques) **mis à jour** |

## Reste connu

- `exceljs` embarque `unzipper` (Zip Slip) et un `uuid` ancien. Sans effet ici : les classeurs
  importés sont lus en mémoire, jamais extraits sur le disque. La correction proposée par npm
  rétrograde `exceljs` en 1.x (rupture) ; à revoir à la prochaine version d'`exceljs`.
- Le limiteur d'essais est en mémoire : il se vide au redémarrage du serveur. Suffisant pour une
  installation à un seul serveur ; à déplacer en base si l'application tournait sur plusieurs.
- `script-src 'unsafe-inline'` reste nécessaire aux scripts d'hydratation de Next sans nonce.

## À faire avant une mise en ligne

- `AUTH_SECRET` long et aléatoire, propre à l'installation ; HTTPS obligatoire.
- Changer le mot de passe du compte livré dès la première connexion (Mon compte) et générer ses
  codes de secours.
- Sauvegarde régulière de la base MongoDB.
