"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { actualiserVeille } from "@/modules/tresorerie/actions/veille";

/**
 * Relit les flux à l'ouverture de la page (au plus toutes les 6 heures,
 * le serveur en décide), et à la demande.
 */
export function ActualisationVeille() {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function verifier(force: boolean) {
    demarrer(async () => {
      try {
        const r = await actualiserVeille(force);
        if (r.nouveaux > 0) router.refresh();
        if (force) {
          setMessage(
            r.erreurs.length
              ? `Sources indisponibles : ${r.erreurs.join(" ; ")}`
              : r.nouveaux
                ? `${r.nouveaux} nouveauté${r.nouveaux > 1 ? "s" : ""}`
                : "Rien de nouveau"
          );
        }
      } catch {
        if (force) setMessage("Vérification impossible (pas de connexion ?)");
      }
    });
  }

  useEffect(() => {
    verifier(false);
    // Une seule vérification à l'ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <span className="flex items-center gap-2">
      {message ? <span className="text-xs text-muted-foreground">{message}</span> : null}
      <button
        type="button"
        onClick={() => verifier(true)}
        disabled={enCours}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium hover:bg-muted disabled:opacity-60"
      >
        <RefreshCw size={13} className={enCours ? "animate-spin" : ""} aria-hidden /> Vérifier maintenant
      </button>
    </span>
  );
}
