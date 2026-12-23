"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";

/**
 * Partager un PDF de l'application avec sa pièce jointe, sans service
 * d'envoi (aucun coût) :
 * - sur téléphone (et Windows récent), la feuille de partage du système :
 *   Gmail, Outlook ou WhatsApp s'ouvrent avec le PDF déjà joint ;
 * - ailleurs, un brouillon Gmail pré-rempli s'ouvre et le PDF se télécharge,
 *   à glisser dans le message (un lien mailto ne peut pas joindre de fichier).
 */
export function BoutonPartager({
  url,
  nomFichier,
  sujet,
  texte,
  destinataire,
  libelle,
  className,
}: {
  url: string;
  nomFichier: string;
  sujet: string;
  texte: string;
  destinataire?: string | null;
  libelle: string;
  className?: string;
}) {
  const [enCours, setEnCours] = useState(false);

  async function partager() {
    setEnCours(true);
    try {
      const reponse = await fetch(url, { credentials: "same-origin" });
      if (!reponse.ok) throw new Error("PDF introuvable");
      const fichier = new File([await reponse.blob()], nomFichier, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [fichier] })) {
        await navigator.share({ files: [fichier], title: sujet, text: texte });
        return;
      }
      // Repli : brouillon Gmail + téléchargement du PDF à joindre.
      const lien = document.createElement("a");
      lien.href = URL.createObjectURL(fichier);
      lien.download = nomFichier;
      lien.click();
      setTimeout(() => URL.revokeObjectURL(lien.href), 10_000);
      const brouillon = new URL("https://mail.google.com/mail/");
      brouillon.searchParams.set("view", "cm");
      brouillon.searchParams.set("fs", "1");
      if (destinataire) brouillon.searchParams.set("to", destinataire);
      brouillon.searchParams.set("su", sujet);
      brouillon.searchParams.set("body", `${texte}\n\n(PDF joint : ${nomFichier})`);
      window.open(brouillon.toString(), "_blank", "noopener,noreferrer");
    } catch (err) {
      // Partage annulé par la personne : rien à signaler.
      if (!(err instanceof DOMException && err.name === "AbortError")) console.warn(err);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void partager()}
      disabled={enCours}
      title="Envoyer le PDF (Gmail, WhatsApp…)"
      aria-label={libelle}
      className={className}
    >
      <Share2 size={14} />
    </button>
  );
}
