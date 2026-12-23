"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { AlertTriangle } from "lucide-react";

/**
 * Confirmation dans la page — le remplaçant de `window.confirm()`.
 *
 * La boîte native est bloquée par certains navigateurs intégrés : le bouton
 * n'y faisait alors plus rien, sans un mot, et une suppression semblait
 * cassée. Elle fige aussi toute la page et ne se met pas aux couleurs de
 * l'application.
 *
 * Une seule fenêtre, montée une fois à la racine (`ConfirmationGlobale`), et
 * deux façons de l'appeler :
 *
 *   const ok = await confirmer("Supprimer ce bloc ?");
 *
 *   <form onSubmit={(e) => confirmerAvantEnvoi(e, "Supprimer ce reçu ?")}>
 *
 * Le second cas existe parce qu'un `onSubmit` ne peut pas attendre : on
 * annule l'envoi, on pose la question, et si la réponse est oui on renvoie
 * le formulaire — marqué, pour que la seconde fois passe sans question.
 */

type Demande = {
  message: string;
  libelle: string;
  danger: boolean;
  repondre: (ok: boolean) => void;
};

let demande: Demande | null = null;
const ecouteurs = new Set<() => void>();
const notifier = () => ecouteurs.forEach((e) => e());

function abonner(rappel: () => void) {
  ecouteurs.add(rappel);
  return () => {
    ecouteurs.delete(rappel);
  };
}

/** Pose une question dans la page. Rend `true` si la personne confirme. */
export function confirmer(
  message: string,
  options: { libelle?: string; danger?: boolean } = {}
): Promise<boolean> {
  // Une question à la fois : une nouvelle demande répond « non » à la précédente.
  demande?.repondre(false);
  return new Promise((resoudre) => {
    demande = {
      message,
      libelle: options.libelle ?? "Confirmer",
      // Par défaut on suppose une action à risque : c'est l'usage dominant.
      danger: options.danger ?? true,
      repondre: (ok) => {
        demande = null;
        notifier();
        resoudre(ok);
      },
    };
    notifier();
  });
}

/**
 * À placer dans le `onSubmit` d'un formulaire : il n'est envoyé qu'après
 * confirmation.
 */
export function confirmerAvantEnvoi(
  e: React.FormEvent<HTMLFormElement>,
  message: string,
  options?: { libelle?: string; danger?: boolean }
) {
  const formulaire = e.currentTarget;
  if (formulaire.dataset.confirme === "1") {
    delete formulaire.dataset.confirme;
    return;
  }
  e.preventDefault();
  // Le bouton qui a déclenché l'envoi porte parfois un nom et une valeur
  // utiles à l'action : on le renvoie avec le formulaire.
  const declencheur = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
  void confirmer(message, options).then((ok) => {
    if (!ok || !formulaire.isConnected) return;
    formulaire.dataset.confirme = "1";
    formulaire.requestSubmit(declencheur && declencheur.form === formulaire ? declencheur : undefined);
  });
}

/** La fenêtre elle-même. À monter une seule fois, à la racine. */
export function ConfirmationGlobale() {
  const courante = useSyncExternalStore(
    abonner,
    () => demande,
    () => null
  );
  const bouton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!courante) return;
    bouton.current?.focus();
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") courante.repondre(false);
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [courante]);

  if (!courante) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div aria-hidden className="absolute inset-0 bg-black/30" onClick={() => courante.repondre(false)} />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-describedby="confirmation-message"
        className="relative w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-xl"
      >
        <div className="flex gap-3">
          {courante.danger ? (
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-danger/10 text-danger">
              <AlertTriangle size={16} aria-hidden />
            </span>
          ) : null}
          <p id="confirmation-message" className="whitespace-pre-line text-sm leading-relaxed">
            {courante.message}
          </p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => courante.repondre(false)}
            className="h-9 rounded-md border border-border bg-card px-3.5 text-sm transition-colors hover:bg-muted"
          >
            Annuler
          </button>
          <button
            ref={bouton}
            type="button"
            onClick={() => courante.repondre(true)}
            className={
              courante.danger
                ? "h-9 rounded-md bg-danger px-3.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
                : "h-9 rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            }
          >
            {courante.libelle}
          </button>
        </div>
      </div>
    </div>
  );
}
