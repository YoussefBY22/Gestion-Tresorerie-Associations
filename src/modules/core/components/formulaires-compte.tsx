"use client";

import { useActionState, useState } from "react";
import { Copy, Download, Eye, EyeOff } from "lucide-react";
import {
  changerMotDePasse,
  genererCodesSecours,
  reinitialiserParCode,
  type Retour,
} from "@/modules/core/actions/compte";
import { Button } from "@/components/ui/button";
import { Champ } from "@/components/ui/champ";
import { Input } from "@/components/ui/input";

function Message({ retour }: { retour: Retour }) {
  if (!retour) return null;
  return (
    <p
      role="status"
      className={`rounded-md px-3 py-2 text-[13px] ${
        retour.ok ? "bg-success/10 text-success" : "border border-danger/40 bg-danger/5 text-danger"
      }`}
    >
      {retour.message}
    </p>
  );
}

/** Champ mot de passe avec bouton « afficher » (utile au téléphone). */
function ChampSecret({ name, autoComplete }: { name: string; autoComplete: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        name={name}
        type={visible ? "text" : "password"}
        required
        autoComplete={autoComplete}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Masquer" : "Afficher"}
        className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        {visible ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}

export function FormulaireMotDePasse() {
  const [retour, action, enCours] = useActionState(changerMotDePasse, null);
  return (
    <form action={action} className="space-y-4">
      <Champ libelle="Mot de passe actuel">
        <ChampSecret name="actuel" autoComplete="current-password" />
      </Champ>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Champ libelle="Nouveau mot de passe" aide="12 caractères au moins. Une phrase courte est plus sûre et plus facile à retenir.">
          <ChampSecret name="nouveau" autoComplete="new-password" />
        </Champ>
        <Champ libelle="Confirmation">
          <ChampSecret name="confirmation" autoComplete="new-password" />
        </Champ>
      </div>
      <Message retour={retour} />
      <Button type="submit" disabled={enCours}>
        {enCours ? "Enregistrement…" : "Changer le mot de passe"}
      </Button>
    </form>
  );
}

export function FormulaireCodesSecours({ restants }: { restants: number }) {
  const [retour, action, enCours] = useActionState(genererCodesSecours, null);
  const codes = retour?.codes;

  if (codes) {
    const texte = `Codes de secours — Trésorerie\nChaque code ne sert qu'une fois.\n\n${codes.join("\n")}\n`;
    return (
      <div className="space-y-3">
        <Message retour={retour} />
        <ol className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-3 font-mono text-sm sm:grid-cols-5">
          {codes.map((c) => (
            <li key={c} className="text-center tabular-nums">
              {c}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => void navigator.clipboard?.writeText(texte)}>
            <Copy size={14} /> Copier
          </Button>
          <a
            href={`data:text/plain;charset=utf-8,${encodeURIComponent(texte)}`}
            download="codes-secours-tresorerie.txt"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-muted"
          >
            <Download size={14} /> Télécharger
          </a>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-3">
      <p className="text-[13px] text-muted-foreground">
        {restants > 0 ? `${restants} code(s) encore valable(s).` : "Aucun code valable."} Générer de nouveaux codes annule les précédents.
      </p>
      <Champ libelle="Mot de passe actuel">
        <ChampSecret name="actuel" autoComplete="current-password" />
      </Champ>
      <Message retour={retour} />
      <Button type="submit" variant="outline" disabled={enCours}>
        {enCours ? "Génération…" : "Générer 10 codes de secours"}
      </Button>
    </form>
  );
}

export function FormulaireReinitialisation() {
  const [retour, action, enCours] = useActionState(reinitialiserParCode, null);
  if (retour?.ok) {
    return (
      <div className="space-y-4">
        <Message retour={retour} />
        <a
          href="/login"
          className="flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground hover:bg-primary-hover"
        >
          Se connecter
        </a>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <Champ libelle="Adresse e-mail">
        <Input name="email" type="email" required autoComplete="username" placeholder="vous@exemple.org" />
      </Champ>
      <Champ libelle="Code de secours" aide="Un des dix codes générés depuis Mon compte, au format ABCD-EFGH. Chaque code ne sert qu'une fois.">
        <Input name="code" required autoComplete="one-time-code" placeholder="ABCD-EFGH" className="font-mono uppercase" />
      </Champ>
      <Champ libelle="Nouveau mot de passe" aide="12 caractères au moins.">
        <ChampSecret name="nouveau" autoComplete="new-password" />
      </Champ>
      <Champ libelle="Confirmation">
        <ChampSecret name="confirmation" autoComplete="new-password" />
      </Champ>
      <Message retour={retour} />
      <Button type="submit" size="lg" className="w-full" disabled={enCours}>
        {enCours ? "Vérification…" : "Redéfinir le mot de passe"}
      </Button>
    </form>
  );
}
