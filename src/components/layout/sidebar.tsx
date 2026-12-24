"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu,
  X,
  ArrowLeftRight,
  BarChart3,
  Bell,
  LogOut,
  Trash2,
  BookOpen,
  CalendarClock,
  CircleDot,
  ClipboardList,
  FileBarChart,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Landmark,
  LayoutDashboard,
  Package,
  PieChart,
  Receipt,
  Scale,
  ScrollText,
  Settings,
  Wallet,
  Search,
} from "lucide-react";
import { Marque } from "@/components/ui/marque";
import { BoutonVisite } from "@/modules/core/components/visite-guidee";
import { ouvrirPalette } from "@/components/layout/palette-commandes";
import { SelecteurTheme } from "@/components/layout/selecteur-theme";
import { cn } from "@/lib/utils";
import { seDeconnecter } from "@/modules/core/actions/session";
import type { Theme } from "@/modules/core/services/theme";
import {
  LIBELLES_SECTION,
  type SectionNav,
} from "@/modules/core/modules-registry";

/** Résolution nom → composant : le registre ne transporte que des chaînes. */
const ICONES: Record<
  string,
  React.ComponentType<{ size?: number; strokeWidth?: number }>
> = {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  ClipboardList,
  FileBarChart,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Landmark,
  LayoutDashboard,
  Package,
  PieChart,
  Receipt,
  Scale,
  ScrollText,
  Settings,
  Wallet,
};

/** Entrée de navigation sérialisable (traversée serveur → client). */
export type EntreeNav = {
  code: string;
  libelle: string;
  href?: string;
  icone: string;
  section: SectionNav;
  sprint?: string;
};

function Icone({ nom }: { nom: string }) {
  const C = ICONES[nom] ?? CircleDot;
  return <C size={16} strokeWidth={1.75} />;
}

const ORDRE_SECTIONS: SectionNav[] = [
  "general",
  "comptes",
  "facturation",
  "registres",
  "fiscalite",
  "pilotage",
  "metier",
  "administration",
  "developpement",
];

/**
 * L'entrée active est celle dont l'adresse est le plus long préfixe de la
 * page courante. Sans cette règle, « Rapports » (/tresorerie/documentation)
 * et la page de ses modèles (/tresorerie/documentation/modeles) ne
 * s'éclaireraient pas ensemble, et l'administration perdrait sa surbrillance
 * en passant d'un onglet à l'autre.
 */
function entreeActive(entrees: EntreeNav[], pathname: string): string | null {
  let meilleure: { code: string; longueur: number } | null = null;
  for (const e of entrees) {
    if (!e.href) continue;
    const correspond =
      e.href === "/"
        ? pathname === "/"
        : pathname === e.href ||
          pathname.startsWith(`${e.href}/`) ||
          (e.href.startsWith("/admin") && pathname.startsWith("/admin"));
    if (correspond && (!meilleure || e.href.length > meilleure.longueur)) {
      meilleure = { code: e.code, longueur: e.href.length };
    }
  }
  return meilleure?.code ?? null;
}

export function Sidebar({
  entrees,
  nomStructure = "Trésorerie",
  slogan,
  utilisateur,
  nonLues = 0,
  theme,
  themeVerrouille = false,
}: {
  entrees: EntreeNav[];
  nomStructure?: string;
  slogan?: string;
  utilisateur?: { nom?: string | null; email?: string | null };
  /** Notifications non lues, pour le compteur. */
  nonLues?: number;
  theme: Theme;
  themeVerrouille?: boolean;
}) {
  const pathname = usePathname();
  const active = entreeActive(entrees, pathname);
  // Sous 1024 px, la barre devient un tiroir : elle prenait sinon 240 px sur
  // un écran de téléphone qui n'en a que 375.
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    if (!ouvert) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOuvert(false);
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [ouvert]);

  const sections = ORDRE_SECTIONS.map((section) => ({
    section,
    titre: LIBELLES_SECTION[section],
    items: entrees.filter((e) => e.section === section),
  })).filter((s) => s.items.length > 0);

  const ligne = (estActive: boolean) =>
    cn(
      "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors duration-150",
      estActive
        ? "bg-sidebar-strong/[0.08] font-medium text-sidebar-strong"
        : "hover:bg-sidebar-strong/[0.05] hover:text-sidebar-strong",
    );
  const nom = utilisateur?.nom?.trim() || "Compte";

  return (
    <>
      {/* Barre haute, mobile seulement : le bouton qui ouvre le tiroir. */}
      <div className="fixed inset-x-0 top-0 z-30 flex h-12 items-center gap-2 border-b border-sidebar-strong/[0.06] bg-sidebar px-3 text-sidebar-foreground lg:hidden">
        <button
          type="button"
          onClick={() => setOuvert(true)}
          aria-label="Ouvrir la navigation"
          aria-expanded={ouvert}
          className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-sidebar-strong/[0.08] hover:text-sidebar-strong"
        >
          <Menu size={18} />
        </button>
        <span className="text-sidebar-active">
          <Marque taille={22} couleur="currentColor" titre="" />
        </span>
        <span className="truncate text-sm font-semibold text-sidebar-strong">
          {nomStructure}
        </span>
      </div>
      {ouvert ? (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setOuvert(false)}
          aria-hidden
        />
      ) : null}
      <aside
        onClick={(e) => {
          // Un lien suivi referme le tiroir (sans effet sur grand écran).
          if ((e.target as HTMLElement).closest("a")) setOuvert(false);
        }}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-screen w-60 shrink-0 flex-col border-r border-sidebar-strong/[0.06] bg-sidebar text-sidebar-foreground transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0",
          ouvert ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center gap-2.5 px-4">
          <span className="text-sidebar-active">
            <Marque taille={28} couleur="currentColor" titre="" />
          </span>
          <div className="min-w-0 leading-tight">
            <p
              className="truncate text-sm font-semibold text-sidebar-strong"
              title={nomStructure}
            >
              {nomStructure}
            </p>
            {slogan?.trim() ? (
              <p className="truncate text-[11px] text-sidebar-muted">
                {slogan}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setOuvert(false)}
            aria-label="Fermer la navigation"
            className="ml-auto flex h-7 w-7 items-center justify-center rounded-md text-sidebar-muted hover:bg-sidebar-strong/[0.08] hover:text-sidebar-strong lg:hidden"
          >
            <X size={16} />
          </button>
        </div>

        {/* Aller directement à une page ou une action (Ctrl+K). */}
        <div className="px-2.5 pb-1">
          <button
            type="button"
            onClick={ouvrirPalette}
            className="flex h-8 w-full items-center gap-2 rounded-md border border-sidebar-strong/[0.08] px-2.5 text-[13px] text-sidebar-muted transition-colors hover:bg-sidebar-strong/[0.06] hover:text-sidebar-strong"
          >
            <Search size={14} aria-hidden />
            <span className="flex-1 text-left">Aller à…</span>
            <kbd className="text-[11px]">Ctrl K</kbd>
          </button>
        </div>

        <nav data-tour="navigation" className="flex-1 space-y-4 overflow-y-auto px-2.5 pb-4 pt-2 [scrollbar-color:rgb(255_255_255/0.12)_transparent] [scrollbar-width:thin]">
          {sections.map(({ section, titre, items }) => (
            <div key={section}>
              {titre ? (
                <p className="px-2.5 pb-1 text-[11px] font-medium text-sidebar-muted">
                  {titre}
                </p>
              ) : null}
              <ul className="space-y-px">
                {items.map((item) => {
                  if (!item.href) {
                    return (
                      <li key={item.code}>
                        <span
                          title={`Disponible en ${item.sprint ?? "version ultérieure"}`}
                          className="flex h-8 cursor-not-allowed items-center gap-2.5 rounded-md px-2.5 text-[13px] opacity-40"
                        >
                          <Icone nom={item.icone} />
                          <span className="flex-1 truncate">
                            {item.libelle}
                          </span>
                        </span>
                      </li>
                    );
                  }
                  const estActive = item.code === active;
                  return (
                    <li key={item.code}>
                      <Link
                        href={item.href}
                        aria-current={estActive ? "page" : undefined}
                        className={ligne(estActive)}
                      >
                        <span
                          className={cn(
                            "shrink-0",
                            estActive
                              ? "text-sidebar-active"
                              : "text-sidebar-muted",
                          )}
                        >
                          <Icone nom={item.icone} />
                        </span>
                        <span className="truncate">{item.libelle}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/*
        Pied : ce qui concerne la personne, pas la trésorerie. Il vivait dans
        une barre haute de 64 px, présente sur chaque page, qui portait aussi
        une recherche menant à une page supprimée.
      */}
        <div className="border-t border-sidebar-strong/[0.06] px-2.5 pb-3 pt-2.5">
          <div className="flex items-center gap-1 px-1" data-tour="pied-barre">
            <Link
              href="/notifications"
              title={
                nonLues
                  ? `${nonLues} notification(s) non lue(s)`
                  : "Notifications"
              }
              aria-label={
                nonLues ? `Notifications, ${nonLues} non lues` : "Notifications"
              }
              aria-current={pathname === "/notifications" ? "page" : undefined}
              className={cn(
                "relative flex h-8 w-8 items-center justify-center rounded-md transition-colors",
                pathname === "/notifications"
                  ? "bg-sidebar-strong/[0.08] text-sidebar-strong"
                  : "text-sidebar-muted hover:bg-sidebar-strong/[0.06] hover:text-sidebar-strong",
              )}
            >
              <Bell size={16} strokeWidth={1.75} />
              {nonLues > 0 ? (
                <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-sidebar-active" />
              ) : null}
            </Link>
            <Link
              href="/corbeille"
              title="Corbeille"
              aria-label="Corbeille"
              aria-current={pathname === "/corbeille" ? "page" : undefined}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-md transition-colors",
                pathname === "/corbeille"
                  ? "bg-sidebar-strong/[0.08] text-sidebar-strong"
                  : "text-sidebar-muted hover:bg-sidebar-strong/[0.06] hover:text-sidebar-strong",
              )}
            >
              <Trash2 size={16} strokeWidth={1.75} />
            </Link>
            <BoutonVisite className="flex h-8 w-8 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-strong/[0.06] hover:text-sidebar-strong" />
            {themeVerrouille ? null : (
              <div className="ml-auto">
                <SelecteurTheme theme={theme} variante="barre" />
              </div>
            )}
          </div>

          <div className="mt-2.5 flex items-center gap-2.5 border-t border-sidebar-strong/[0.06] px-1.5 pt-3">
            {/* Nom et adresse : lien vers Mon compte (mot de passe, codes de secours). */}
            <Link
              href="/compte"
              title="Mon compte"
              data-tour="compte"
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-0.5 transition-colors hover:bg-sidebar-strong/[0.06]"
            >
            <span
                aria-hidden
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sidebar-strong/[0.1] text-xs font-medium text-sidebar-strong"
              >
                {nom.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1 leading-tight">
                <p
                  className="truncate text-[13px] font-medium text-sidebar-strong"
                  title={nom}
                >
                  {nom}
                </p>
                {utilisateur?.email ? (
                  <p
                    className="truncate text-[11px] text-sidebar-muted"
                    title={utilisateur.email}
                  >
                    {utilisateur.email}
                  </p>
                ) : null}
              </div>
            </Link>
            <form action={seDeconnecter}>
              <button
                type="submit"
                title="Se déconnecter"
                aria-label="Se déconnecter"
                className="flex h-7 w-7 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-strong/[0.08] hover:text-sidebar-strong"
              >
                <LogOut size={15} strokeWidth={1.75} />
              </button>
            </form>
          </div>
        </div>
      </aside>
    </>
  );
}
