import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getParametre } from "@/modules/core/services/parametrage";
import { verifierBase } from "@/lib/db";
import { Marque } from "@/components/ui/marque";
import { FormulaireReinitialisation } from "@/modules/core/components/formulaires-compte";
import { DecorConnexion } from "../login/decor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mot de passe oublié" };

/**
 * Récupération d'accès par code de secours, sans e-mail ni service tiers.
 * Sans code : un administrateur redéfinit le mot de passe (Administration ›
 * Comptes), ou, sur le poste qui héberge l'application,
 * `npm run mot-de-passe -- adresse@exemple.org`.
 */
export default async function MotDePasseOubliePage() {
  const base = await verifierBase();
  const fond = base.ok
    ? await getParametre<string>("apparence.fondConnexion").catch(() => "aurore")
    : "aurore";

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      <DecorConnexion fond={fond} />
      <div className="relative z-10 w-full max-w-md">
        <div className="anim-apparition mb-6 flex flex-col items-center text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl border border-border bg-card text-primary shadow-sm">
            <Marque taille={30} couleur="currentColor" titre="" />
          </span>
          <h1 className="mt-4 text-xl font-semibold">Mot de passe oublié</h1>
          <p className="mt-1 text-sm text-muted-foreground">Avec l&apos;un de vos codes de secours</p>
        </div>
        <div className="anim-apparition rounded-xl border border-border bg-card p-6 shadow-lg shadow-black/5">
          <FormulaireReinitialisation />
          <p className="mt-4 text-center text-xs text-muted-foreground">
            Pas de code ? Un administrateur peut redéfinir votre mot de passe.
          </p>
        </div>
        <Link
          href="/login"
          className="mt-5 flex items-center justify-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft size={14} aria-hidden /> Retour à la connexion
        </Link>
      </div>
    </main>
  );
}
