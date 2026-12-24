"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import type { EntreeNav } from "@/components/layout/sidebar";
import { cn } from "@/lib/utils";

/**
 * Aller directement où l'on veut : Ctrl+K (ou le bouton en haut du menu)
 * ouvre une recherche sur les pages, les actions courantes et les listes
 * déjà filtrées (factures en retard, opérations sans pièce…).
 */

const EVENEMENT = "palette-commandes";

export function ouvrirPalette() {
  window.dispatchEvent(new Event(EVENEMENT));
}

type Commande = { libelle: string; href: string; groupe: "Actions" | "À traiter" | "Pages"; mots?: string };

const ACTIONS: Commande[] = [
  { libelle: "Nouvelle facture", href: "/tresorerie/factures#nouvelle", groupe: "Actions", mots: "émettre facturer sponsoring client" },
  { libelle: "Nouvelle opération (dépense ou recette)", href: "/tresorerie/flux#saisir", groupe: "Actions", mots: "saisir dépense recette encaissement paiement" },
  { libelle: "Nouveau don", href: "/tresorerie/registres/dons#nouveau", groupe: "Actions", mots: "aide donation legs subvention" },
  { libelle: "Nouveau bon de commande", href: "/tresorerie/bons-commande#nouveau", groupe: "Actions", mots: "achat fournisseur commander" },
  { libelle: "Nouveau fournisseur", href: "/tresorerie/registres/fournisseurs#nouveau", groupe: "Actions" },
  { libelle: "Importer un relevé bancaire", href: "/tresorerie/caisse", groupe: "Actions", mots: "banque rapprochement pdf photo" },
  { libelle: "Rapport financier", href: "/tresorerie/caisse", groupe: "Actions", mots: "rapport mensuel graphiques word" },
  { libelle: "Déclaration du mois", href: "/tresorerie/declaration", groupe: "Actions", mots: "tva retenue timbre impôts" },
  { libelle: "Factures en retard de paiement", href: "/tresorerie/factures?statut=RETARD", groupe: "À traiter", mots: "relancer impayées" },
  { libelle: "Factures à encaisser", href: "/tresorerie/factures?statut=EMISE", groupe: "À traiter", mots: "créances impayées" },
  { libelle: "Opérations sans pièce", href: "/tresorerie/flux?piece=manquante", groupe: "À traiter", mots: "justificatif manquant" },
  { libelle: "Dons sans CIN", href: "/tresorerie/registres/dons?cin=manquante", groupe: "À traiter", mots: "donateur identité" },
  { libelle: "Cotisations en attente", href: "/tresorerie/registres/cotisations?statut=attente", groupe: "À traiter", mots: "adhérents membres impayées" },
  { libelle: "Bons de commande en retard de livraison", href: "/tresorerie/bons-commande?statut=RETARD", groupe: "À traiter" },
  { libelle: "Modèles de facture et de reçu", href: "/tresorerie/documentation/modeles", groupe: "Pages", mots: "personnaliser canevas éditeur" },
  { libelle: "Coordonnées, banque et RIB de l'association", href: "/admin/parametrage", groupe: "Pages", mots: "paramétrage adresse matricule" },
];

const normaliser = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function PaletteCommandes({ entrees }: { entrees: EntreeNav[] }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [requete, setRequete] = useState("");
  const [actif, setActif] = useState(0);
  const champ = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const ouvrir = () => {
      setRequete("");
      setActif(0);
      setOuvert(true);
    };
    const clavier = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOuvert((o) => {
          if (!o) {
            setRequete("");
            setActif(0);
          }
          return !o;
        });
      }
    };
    window.addEventListener(EVENEMENT, ouvrir);
    window.addEventListener("keydown", clavier);
    return () => {
      window.removeEventListener(EVENEMENT, ouvrir);
      window.removeEventListener("keydown", clavier);
    };
  }, []);

  useEffect(() => {
    if (ouvert) champ.current?.focus();
  }, [ouvert]);

  // Une action n'est proposée que si sa page l'est au menu (droits, modules).
  const commandes = useMemo(() => {
    const pages: Commande[] = entrees.filter((e) => e.href).map((e) => ({ libelle: e.libelle, href: e.href as string, groupe: "Pages" }));
    // Même module au menu (« tresorerie », « admin ») : l'action est permise.
    const moduleDe = (href: string) => href.split(/[?#]/)[0].split("/")[1] ?? "";
    const modules = new Set(pages.map((p) => moduleDe(p.href)).filter(Boolean));
    const accessible = (href: string) => modules.has(moduleDe(href));
    return [...ACTIONS.filter((a) => accessible(a.href)), ...pages];
  }, [entrees]);

  const resultats = useMemo(() => {
    const q = normaliser(requete.trim());
    if (!q) return commandes;
    const mots = q.split(/\s+/);
    return commandes
      .map((c) => {
        const cible = normaliser(`${c.libelle} ${c.mots ?? ""}`);
        if (!mots.every((m) => cible.includes(m))) return null;
        // Le libellé qui commence par la recherche passe devant.
        return { c, rang: normaliser(c.libelle).startsWith(q) ? 0 : normaliser(c.libelle).includes(q) ? 1 : 2 };
      })
      .filter((x): x is { c: Commande; rang: number } => x !== null)
      .sort((a, b) => a.rang - b.rang)
      .map((x) => x.c);
  }, [commandes, requete]);

  function aller(c: Commande | undefined) {
    if (!c) return;
    setOuvert(false);
    router.push(c.href);
  }

  if (!ouvert) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Aller à">
      <div className="absolute inset-0" onClick={() => setOuvert(false)} />
      <div className="relative w-full max-w-xl overflow-hidden rounded-xl border border-border bg-card shadow-xl">
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search size={16} className="shrink-0 text-muted-foreground" aria-hidden />
          <input
            ref={champ}
            value={requete}
            onChange={(e) => {
              setRequete(e.target.value);
              setActif(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOuvert(false);
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActif((i) => Math.min(resultats.length - 1, i + 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActif((i) => Math.max(0, i - 1));
              }
              if (e.key === "Enter") aller(resultats[actif]);
            }}
            placeholder="Aller à une page, une action, une liste à traiter"
            aria-label="Rechercher une page ou une action"
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border border-border px-1.5 text-[11px] text-muted-foreground">Échap</kbd>
        </div>
        <ul className="max-h-[55vh] overflow-y-auto p-1.5" role="listbox">
          {resultats.length === 0 ? <li className="px-3 py-6 text-center text-sm text-muted-foreground">Rien ne correspond</li> : null}
          {resultats.map((c, i) => {
            const entete = i === 0 || resultats[i - 1].groupe !== c.groupe ? c.groupe : null;
            return (
              <li key={`${c.groupe}-${c.href}-${c.libelle}`}>
                {entete ? <p className="px-2.5 pb-1 pt-2 text-[11px] font-medium text-muted-foreground">{entete}</p> : null}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === actif}
                  onMouseEnter={() => setActif(i)}
                  onClick={() => aller(c)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm",
                    i === actif ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{c.libelle}</span>
                  {i === actif ? <CornerDownLeft size={14} aria-hidden /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
