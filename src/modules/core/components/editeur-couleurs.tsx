"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, Palette as IconePalette, RotateCcw, TriangleAlert } from "lucide-react";
import {
  PALETTES,
  barreClaire,
  couleurValide,
  melanger,
  texteBarre,
  verifierPalette,
} from "@/modules/core/apparence";
import {
  enregistrerCouleurs,
  reinitialiserApparence,
} from "@/modules/core/actions/parametrage";
import { Button } from "@/components/ui/button";
import { confirmer } from "@/components/ui/confirmation";

/**
 * Éditeur de l'apparence : cinq palettes toutes faites, puis « Personnaliser »
 * pour choisir soi-même la couleur principale (boutons, courbes) et la
 * couleur secondaire (barre latérale) — au sélecteur, en hexadécimal ou en
 * RVB. Un aperçu montre la barre et un bouton ; les combinaisons qui se
 * liraient mal sont signalées avant d'être appliquées, pas après.
 */
export function EditeurCouleurs({
  primaire: primaireInitiale,
  secondaire: secondaireInitiale,
  peutEcrire,
}: {
  primaire: string;
  secondaire: string;
  peutEcrire: boolean;
}) {
  const [primaire, setPrimaire] = useState(primaireInitiale);
  const [secondaire, setSecondaire] = useState(secondaireInitiale);
  const [perso, setPerso] = useState(
    !PALETTES.some((p) => p.primaire === primaireInitiale && p.secondaire === secondaireInitiale)
  );
  const [enCours, demarrer] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const alertes = useMemo(() => verifierPalette(primaire, secondaire), [primaire, secondaire]);
  const modifie = primaire !== primaireInitiale || secondaire !== secondaireInitiale;

  function appliquer() {
    const donnees = new FormData();
    donnees.set("primaire", primaire);
    donnees.set("secondaire", secondaire);
    setMessage(null);
    demarrer(async () => {
      try {
        await enregistrerCouleurs(donnees);
        setMessage("Couleurs appliquées");
      } catch (err) {
        setMessage(err instanceof Error ? err.message : String(err));
      }
    });
  }

  async function toutReinitialiser() {
    if (
      !(await confirmer(
        "Remettre toute l'apparence d'origine ? Couleurs, thème par défaut et fond de l'écran de connexion reviennent à leur valeur initiale.",
        { libelle: "Réinitialiser", danger: false }
      ))
    ) {
      return;
    }
    demarrer(async () => {
      await reinitialiserApparence();
      const origine = PALETTES[0];
      setPrimaire(origine.primaire);
      setSecondaire(origine.secondaire);
      setPerso(false);
      setMessage("Apparence d'origine rétablie");
    });
  }

  return (
    <div className="space-y-4">
      {/* Palettes */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {PALETTES.map((p) => {
          const choisie = !perso && p.primaire === primaire && p.secondaire === secondaire;
          return (
            <button
              key={p.code}
              type="button"
              disabled={!peutEcrire}
              onClick={() => {
                setPrimaire(p.primaire);
                setSecondaire(p.secondaire);
                setPerso(false);
              }}
              aria-pressed={choisie}
              className={`flex items-center gap-2 rounded-lg border p-2 text-left text-sm transition-colors ${
                choisie ? "border-primary ring-1 ring-primary" : "border-border hover:bg-muted/60"
              }`}
            >
              <span className="flex shrink-0 overflow-hidden rounded-md" aria-hidden>
                <span className="h-7 w-4" style={{ background: p.secondaire }} />
                <span className="h-7 w-4" style={{ background: p.primaire }} />
              </span>
              <span className="min-w-0 flex-1 truncate">{p.nom}</span>
              {choisie ? <Check size={14} className="shrink-0 text-primary" /> : null}
            </button>
          );
        })}
        <button
          type="button"
          disabled={!peutEcrire}
          onClick={() => setPerso(true)}
          aria-pressed={perso}
          className={`flex items-center gap-2 rounded-lg border p-2 text-left text-sm transition-colors ${
            perso ? "border-primary ring-1 ring-primary" : "border-dashed border-border hover:bg-muted/60"
          }`}
        >
          <IconePalette size={16} className="shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">Personnaliser</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="space-y-3">
          {perso ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ChampCouleur
                libelle="Couleur principale"
                aide="Boutons, liens, courbes"
                valeur={primaire}
                onChange={setPrimaire}
                disabled={!peutEcrire}
              />
              <ChampCouleur
                libelle="Couleur secondaire"
                aide="Barre latérale"
                valeur={secondaire}
                onChange={setSecondaire}
                disabled={!peutEcrire}
              />
            </div>
          ) : null}

          {alertes.length ? (
            <ul className="space-y-1.5">
              {alertes.map((a) => (
                <li
                  key={a.message}
                  className={`flex items-start gap-2 rounded-md px-3 py-2 text-[13px] ${
                    a.niveau === "attention" ? "bg-warning/10 text-warning" : "bg-muted text-muted-foreground"
                  }`}
                >
                  <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />
                  {a.message}
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-1.5 text-[13px] text-success">
              <Check size={14} aria-hidden /> Combinaison lisible
            </p>
          )}

          {peutEcrire ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" disabled={!modifie || enCours} onClick={appliquer}>
                {enCours ? "Application…" : "Appliquer"}
              </Button>
              {modifie ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPrimaire(primaireInitiale);
                    setSecondaire(secondaireInitiale);
                  }}
                >
                  Annuler
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="ml-auto"
                disabled={enCours}
                onClick={() => void toutReinitialiser()}
              >
                <RotateCcw size={14} aria-hidden /> Réinitialiser l&apos;apparence
              </Button>
              {message ? (
                <span role="status" className="w-full text-xs text-muted-foreground">
                  {message}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <Apercu primaire={primaire} secondaire={secondaire} />
      </div>
    </div>
  );
}

/** Une barre latérale et un bouton, aux couleurs choisies. */
function Apercu({ primaire, secondaire }: { primaire: string; secondaire: string }) {
  const texte = texteBarre(secondaire);
  const actif = barreClaire(secondaire) ? primaire : melanger(primaire, "#ffffff", 0.8);
  return (
    <div aria-label="Aperçu" className="flex overflow-hidden rounded-lg border border-border">
      <div className="w-28 space-y-1.5 p-2.5" style={{ background: secondaire }}>
        <p className="truncate text-[11px] font-semibold" style={{ color: texte.fort }}>
          Mon association
        </p>
        <p
          className="rounded px-1.5 py-1 text-[10px] font-medium"
          style={{ color: texte.fort, background: `${texte.fort}14`, boxShadow: `inset 2px 0 ${actif}` }}
        >
          Opérations
        </p>
        <p className="px-1.5 text-[10px]" style={{ color: texte.normal }}>
          Factures
        </p>
        <p className="px-1.5 text-[10px]" style={{ color: texte.discret }}>
          Budget
        </p>
      </div>
      <div className="flex flex-1 flex-col justify-center gap-2 bg-background p-3">
        <span
          className="inline-flex h-7 items-center justify-center rounded-md px-2 text-[11px] font-medium text-white"
          style={{ background: primaire }}
        >
          Nouvelle opération
        </span>
        <svg viewBox="0 0 100 30" className="h-8 w-full" aria-hidden>
          <polyline
            points="0,26 20,20 40,22 60,12 80,9 100,4"
            fill="none"
            stroke={primaire}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}

/** Sélecteur natif + hexadécimal + RVB, synchronisés. */
function ChampCouleur({
  libelle,
  aide,
  valeur,
  onChange,
  disabled,
}: {
  libelle: string;
  aide: string;
  valeur: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const [hex, setHex] = useState(valeur);
  const [suivie, setSuivie] = useState(valeur);
  // Resynchronise le champ texte quand la couleur change ailleurs (palette,
  // sélecteur, RVB) — sans effet : on compare au rendu.
  if (valeur !== suivie) {
    setSuivie(valeur);
    setHex(valeur);
  }
  const rvb = [1, 3, 5].map((i) => parseInt(valeur.slice(i, i + 2), 16));
  const versHex = (c: number[]) =>
    `#${c.map((v) => Math.max(0, Math.min(255, v || 0)).toString(16).padStart(2, "0")).join("")}`;

  return (
    <fieldset className="space-y-2 rounded-lg border border-border p-3" disabled={disabled}>
      <legend className="px-1 text-[13px] font-medium">
        {libelle} <span className="font-normal text-muted-foreground">· {aide}</span>
      </legend>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={valeur}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${libelle} : sélecteur`}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-border bg-card p-0.5"
        />
        <input
          value={hex}
          onChange={(e) => {
            setHex(e.target.value);
            const ok = couleurValide(e.target.value);
            if (ok && ok.length === 7) onChange(ok);
          }}
          aria-label={`${libelle} : hexadécimal`}
          spellCheck={false}
          className="h-9 w-full min-w-0 rounded-md border border-border bg-card px-2 font-mono text-sm uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {["R", "V", "B"].map((canal, i) => (
          <label key={canal} className="flex items-center gap-1 text-xs text-muted-foreground">
            {canal}
            <input
              type="number"
              min={0}
              max={255}
              value={Number.isFinite(rvb[i]) ? rvb[i] : 0}
              onChange={(e) => {
                const c = [...rvb];
                c[i] = Number(e.target.value);
                onChange(versHex(c));
              }}
              aria-label={`${libelle} : ${canal === "V" ? "vert" : canal === "R" ? "rouge" : "bleu"}`}
              className="h-8 w-full min-w-0 rounded-md border border-border bg-card px-1.5 text-right text-xs tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
