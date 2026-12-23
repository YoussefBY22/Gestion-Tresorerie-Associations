import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { verifierBase } from "@/lib/db";
import { resoudreTheme } from "@/modules/core/services/theme";
import { getParametre } from "@/modules/core/services/parametrage";
import { SelecteurTheme } from "@/components/layout/selecteur-theme";
import { Button } from "@/components/ui/button";
import { Marque } from "@/components/ui/marque";
import { DecorConnexion } from "./decor";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Connexion",
  description: "Gestion complète de la trésorerie d'associations et clubs.",
};

/**
 * Écran de connexion.
 *
 * E-mail et mot de passe, et rien d'autre : l'application ne dépend d'aucun
 * fournisseur d'identité externe. Une association doit pouvoir ouvrir ses
 * comptes le soir d'une assemblée générale, sans qu'un service tiers soit
 * sur le chemin.
 *
 * Deux choix de rédaction qui ont leur raison :
 *
 * - **L'avertissement « base injoignable » est affiché avant toute saisie.**
 *   Sans lui, l'authentification échoue sur un « identifiants invalides »
 *   trompeur : le mot de passe est bon, c'est la base qui manque. On ne laisse
 *   personne douter de sa mémoire à cause d'une variable d'environnement.
 * - **Le refus ne distingue jamais** « compte inconnu » de « mot de passe
 *   faux ». Les distinguer dirait à un inconnu quelles adresses existent.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; code?: string; callbackUrl?: string }>;
}) {
  const { error, code, callbackUrl: brut } = await searchParams;
  // Seul un chemin interne est accepté comme retour après connexion : une
  // adresse extérieure (« //site.com », « https://… ») ferait de l'écran de
  // connexion un tremplin vers un autre site.
  const callbackUrl = brut && /^\/(?!\/)/.test(brut) ? brut : undefined;
  const base = await verifierBase();
  const { theme, verrouille } = await resoudreTheme();
  // Le réglage se lit même base injoignable : on retombe alors sur le défaut.
  const fond = base.ok
    ? await getParametre<string>("apparence.fondConnexion").catch(() => "aurore")
    : "aurore";

  const champ =
    "flex h-11 w-full rounded-md border border-border bg-card px-3 py-2 text-sm " +
    "placeholder:text-muted-foreground focus-visible:outline-none " +
    "focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      <DecorConnexion fond={fond} />

      {!verrouille ? (
        <div className="anim-fondu absolute right-4 top-4 z-10">
          <SelecteurTheme theme={theme} />
        </div>
      ) : null}

      <div className="relative z-10 w-full max-w-md">
        <div className="anim-apparition flex flex-col items-center text-center">
          <div className="rounded-2xl border border-border bg-card p-3 shadow-sm">
            <Marque taille={48} />
          </div>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight">
            Trésorerie
          </h1>
          <p
            className="anim-apparition mt-2 text-balance text-sm text-muted-foreground"
            style={{ animationDelay: "0.12s" }}
          >
            Gestion complète de la trésorerie d&apos;associations et clubs.
          </p>
        </div>

        <div
          className="anim-apparition mt-8 rounded-xl border border-border bg-card p-7 shadow-lg shadow-black/5"
          style={{ animationDelay: "0.2s" }}
        >
          {!base.ok ? (
            <div
              role="alert"
              className="mb-5 rounded-md bg-danger/10 px-4 py-3 text-sm text-danger"
            >
              <p className="font-medium">Base de données injoignable</p>
              <p className="mt-1">
                {base.hote
                  ? `L'application n'arrive pas à joindre MongoDB sur ${base.hote}.`
                  : "MONGODB_URI n'est pas renseigné dans .env.local."}{" "}
                La connexion échouera quel que soit le mot de passe saisi.
              </p>
              <p className="mt-2 text-xs">
                Démarrer la base en local :{" "}
                <code className="rounded bg-danger/10 px-1">
                  npm run base:locale
                </code>{" "}
                · diagnostic :{" "}
                <code className="rounded bg-danger/10 px-1">npm run etat</code>
              </p>
            </div>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="mb-5 rounded-md bg-danger/10 px-4 py-3 text-center text-sm text-danger"
            >
              {code === "trop_essais"
                ? "Trop d'essais. Patientez un quart d'heure avant de réessayer."
                : error === "CredentialsSignin"
                ? "E-mail ou mot de passe incorrect, ou compte désactivé."
                : "Une erreur est survenue pendant la connexion. Réessayez."}
            </p>
          ) : null}

          <form
            className="space-y-4"
            action={async (formData) => {
              "use server";
              try {
                await signIn("credentials", {
                  email: formData.get("email"),
                  motDePasse: formData.get("motDePasse"),
                  redirectTo: callbackUrl ?? "/",
                });
              } catch (err) {
                /*
                 * Un mot de passe faux lève `CredentialsSignin`. Non rattrapée,
                 * cette erreur affichait une page d'erreur serveur (500) au
                 * lieu du message prévu — et l'utilisateur concluait que
                 * l'application était en panne.
                 *
                 * Seules les erreurs d'authentification sont rattrapées : la
                 * redirection de succès est elle aussi levée par Next, et doit
                 * continuer son chemin.
                 */
                if (err instanceof AuthError) {
                  const suite = callbackUrl
                    ? `&callbackUrl=${encodeURIComponent(callbackUrl)}`
                    : "";
                  const motif =
                    "code" in err && typeof err.code === "string" && err.code !== "credentials"
                      ? `&code=${encodeURIComponent(err.code)}`
                      : "";
                  redirect(`/login?error=${err.type}${motif}${suite}`);
                }
                throw err;
              }
            }}
          >
            <label className="block text-sm font-medium">
              Adresse e-mail
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                autoFocus
                placeholder="vous@exemple.org"
                className={champ + " mt-1.5 font-normal"}
              />
            </label>

            <label className="block text-sm font-medium">
              Mot de passe
              <input
                name="motDePasse"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••••••"
                className={champ + " mt-1.5 font-normal"}
              />
            </label>

            <Button type="submit" size="lg" className="w-full">
              Se connecter
            </Button>
          </form>
          <p className="mt-4 text-center">
            <Link
              href="/mot-de-passe-oublie"
              className="text-[13px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Mot de passe oublié ?
            </Link>
          </p>

        </div>

      </div>
    </main>
  );
}
