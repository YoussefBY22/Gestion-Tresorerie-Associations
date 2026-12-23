import Link from "next/link";
import { FileQuestion } from "lucide-react";

/** Page introuvable : dans le style de l'application, avec un chemin de retour. */
export default function PageIntrouvable() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <FileQuestion size={22} aria-hidden />
      </span>
      <h1 className="text-lg font-semibold">Page introuvable</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        L&apos;adresse ne correspond à aucune page, ou l&apos;élément a été supprimé.
      </p>
      <Link
        href="/"
        className="mt-2 inline-flex h-9 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium transition-colors hover:bg-muted"
      >
        Retour à la vue d&apos;ensemble
      </Link>
    </div>
  );
}
