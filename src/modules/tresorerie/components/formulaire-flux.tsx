"use client";

import { useRef, useState } from "react";
import { Paperclip, TriangleAlert } from "lucide-react";
import { saisirFlux } from "@/modules/tresorerie/actions/tresorerie";
import { ScannerPiece } from "@/components/ui/scanner-piece";
import { alerteEspeces } from "@/modules/tresorerie/services/conformite-especes";
import {
  COMPTES,
  LIBELLES_COMPTE,
  LIBELLES_MODE_PAIEMENT,
} from "@/modules/tresorerie/services/caisse";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Saisie d'une opération.
 *
 * Le plafond légal des espèces s'affiche pendant la frappe, dès que le
 * montant et le mode de paiement le déclenchent — et n'empêche pas
 * d'enregistrer. Le trésorier saisit ce qui s'est passé, pas ce qui aurait
 * dû se passer : si le règlement a bien été fait en liquide, le refuser
 * n'aurait fait que sortir l'opération des comptes.
 *
 * Après un enregistrement, le formulaire se vide mais **garde le sens, le
 * mode et la date** : on saisit rarement une seule opération, et les
 * suivantes partagent presque toujours ces trois valeurs.
 */

const CHAMP =
  "flex h-9 w-full rounded-md border border-border bg-card px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function aujourdhuiISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function Champ({
  libelle,
  htmlFor,
  facultatif,
  children,
  className,
}: {
  libelle: string;
  htmlFor: string;
  facultatif?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="flex items-baseline justify-between text-[13px] font-medium">
        {libelle}
        {facultatif ? <span className="text-xs font-normal text-muted-foreground">facultatif</span> : null}
      </label>
      {children}
    </div>
  );
}

export function FormulaireFlux({
  categories,
  typesFlux,
  modesPaiement,
  apresEnregistrement,
}: {
  categories: string[];
  typesFlux: readonly string[];
  modesPaiement: readonly string[];
  /** Appelé après un enregistrement réussi. */
  apresEnregistrement?: () => void;
}) {
  const formulaire = useRef<HTMLFormElement>(null);
  const [type, setType] = useState<string>(typesFlux[0] ?? "ENCAISSEMENT");
  const [montant, setMontant] = useState("");
  const [modePaiement, setModePaiement] = useState<string>(modesPaiement[0] ?? "VIREMENT");
  const [date, setDate] = useState(aujourdhuiISO);
  const champPiece = useRef<HTMLInputElement>(null);
  const [pieceJointe, setPieceJointe] = useState<string | null>(null);
  const [enregistre, setEnregistre] = useState(false);

  const alerte = alerteEspeces({
    type: type === "DECAISSEMENT" ? "DECAISSEMENT" : "ENCAISSEMENT",
    modePaiement,
    montant: Number(montant) || 0,
  });

  return (
    <form
      ref={formulaire}
      action={async (donnees) => {
        await saisirFlux(donnees);
        setMontant("");
        setPieceJointe(null);
        setEnregistre(true);
        window.setTimeout(() => setEnregistre(false), 2500);
        // Les champs non contrôlés se vident ; le sens, le mode et la date restent.
        formulaire.current?.querySelector<HTMLInputElement>("#flux-tiers")?.focus();
        apresEnregistrement?.();
      }}
      className="space-y-4"
    >
      <input type="hidden" name="type" value={type} />
      <div role="radiogroup" aria-label="Sens" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {typesFlux.map((t) => {
          const actif = type === t;
          return (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={actif}
              onClick={() => setType(t)}
              className={cn(
                "h-8 rounded-md text-sm font-medium transition-colors duration-150",
                actif ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t === "ENCAISSEMENT" ? "Entrée" : "Sortie"}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-[1fr_9rem] gap-3">
        <Champ libelle="Tiers" htmlFor="flux-tiers">
          <Input id="flux-tiers" name="tiers" required placeholder="Client, fournisseur, membre" className="h-9" />
        </Champ>
        <Champ libelle="Montant (DT)" htmlFor="flux-montant">
          <Input
            id="flux-montant"
            name="montant"
            type="number"
            min={0.01}
            step="0.001"
            required
            inputMode="decimal"
            value={montant}
            onChange={(e) => setMontant(e.target.value)}
            placeholder="0,000"
            className="h-9 text-right tabular-nums"
          />
        </Champ>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Champ libelle="Catégorie" htmlFor="flux-categorie">
          <select id="flux-categorie" name="categorie" required defaultValue="" className={CHAMP}>
            <option value="" disabled>
              Choisir
            </option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Champ>
        <Champ libelle="Date" htmlFor="flux-date">
          <Input
            id="flux-date"
            name="date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-9"
          />
        </Champ>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Champ libelle="Mode de paiement" htmlFor="flux-mode">
          <select
            id="flux-mode"
            name="modePaiement"
            value={modePaiement}
            onChange={(e) => setModePaiement(e.target.value)}
            className={CHAMP}
          >
            {modesPaiement.map((m) => (
              <option key={m} value={m}>
                {LIBELLES_MODE_PAIEMENT[m] ?? m}
              </option>
            ))}
          </select>
        </Champ>
        {/* Vide, le compte se déduit du mode — mais on peut encaisser un
            chèque et le garder en caisse. */}
        <Champ libelle="Compte" htmlFor="flux-compte">
          <select id="flux-compte" name="compte" defaultValue="" className={CHAMP}>
            <option value="">Selon le mode</option>
            {COMPTES.map((c) => (
              <option key={c} value={c}>
                {LIBELLES_COMPTE[c]}
              </option>
            ))}
          </select>
        </Champ>
      </div>

      <Champ libelle="Pièce justificative" htmlFor="flux-piece" facultatif>
        <Input id="flux-piece" name="justificatifRef" placeholder="Lien ou n° de pièce" className="h-9" />
      </Champ>
      {/* Au téléphone : photographier le reçu, il est redressé et joint en PDF. */}
      <div className="flex flex-wrap items-center gap-2">
        <input ref={champPiece} type="file" name="piece" accept="application/pdf" className="hidden" />
        <ScannerPiece
          libelle={pieceJointe ? "Reprendre la photo" : "Photographier la pièce"}
          nomFichier="piece-operation"
          surPdf={(f) => {
            const transfert = new DataTransfer();
            transfert.items.add(f);
            if (champPiece.current) champPiece.current.files = transfert.files;
            setPieceJointe(f.name);
          }}
        />
        {pieceJointe ? (
          <span className="inline-flex items-center gap-1 text-xs text-success">
            <Paperclip size={12} aria-hidden /> {pieceJointe}
            <button
              type="button"
              aria-label="Retirer la pièce"
              onClick={() => {
                if (champPiece.current) champPiece.current.value = "";
                setPieceJointe(null);
              }}
              className="ml-1 rounded px-1 text-muted-foreground hover:bg-muted"
            >
              ×
            </button>
          </span>
        ) : null}
      </div>
      <Champ libelle="Notes" htmlFor="flux-notes" facultatif>
        <Input id="flux-notes" name="notes" className="h-9" />
      </Champ>

      {alerte ? <AlerteEspeces motif={alerte.motif} consigne={alerte.consigne} /> : null}

      <div className="flex items-center gap-3">
        <Button type="submit" className="flex-1">
          {alerte ? "Enregistrer malgré le dépassement" : "Enregistrer"}
        </Button>
        {enregistre ? (
          <span role="status" className="text-xs text-success">
            Enregistrée
          </span>
        ) : null}
      </div>
    </form>
  );
}

/** Encadré d'alerte partagé par la saisie et la correction d'une opération. */
export function AlerteEspeces({ motif, consigne }: { motif: string; consigne: string }) {
  return (
    <div
      role="alert"
      className="flex gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
    >
      <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
      <span>
        <span className="font-medium">{motif}</span> <span className="text-danger/80">{consigne}</span>
      </span>
    </div>
  );
}
