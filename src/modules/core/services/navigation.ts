import { can, type ModuleCode } from "@/modules/core/rbac";
import { listerModulesAvecEtat } from "@/modules/core/services/parametrage";
import type { EntreeNav } from "@/components/layout/sidebar";
import type { SectionNav } from "@/modules/core/modules-registry";

/**
 * Construit la navigation effective d'un utilisateur (ADR-007).
 *
 * Trois filtres se cumulent :
 *   1. le module existe au registre,
 *   2. il est **actif** dans le paramétrage,
 *   3. l'utilisateur a le droit de le **lire** (RBAC).
 *
 * La trésorerie est l'unique module métier : elle est **dépliée** en ses
 * sections, rangées par usage. Avant, elle tenait en une seule entrée qui
 * ouvrait une seconde barre de dix onglets, laquelle passait sur trois lignes
 * dès que la fenêtre rétrécissait. Une section qu'on utilise tous les jours
 * doit être à un clic, et visible sans avoir à la chercher.
 *
 * Une entrée n'est jamais affichée « pour information » : un lien qui mène à
 * une page refusée fait douter l'utilisateur de son propre compte.
 */

type Section = {
  code: string;
  libelle: string;
  href: string;
  icone: string;
  section: SectionNav;
  module: ModuleCode;
};

const SECTIONS_TRESORERIE: Section[] = [
  { code: "operations", libelle: "Opérations", href: "/tresorerie/flux", icone: "ArrowLeftRight", section: "comptes", module: "tresorerie" },
  { code: "caisse", libelle: "Caisse et banque", href: "/tresorerie/caisse", icone: "Landmark", section: "comptes", module: "tresorerie" },
  { code: "budget", libelle: "Budget", href: "/tresorerie/budget", icone: "PieChart", section: "comptes", module: "tresorerie" },

  { code: "factures", libelle: "Factures", href: "/tresorerie/factures", icone: "FileText", section: "facturation", module: "tresorerie" },
  { code: "recus", libelle: "Reçus", href: "/tresorerie/recus", icone: "Receipt", section: "facturation", module: "tresorerie" },
  { code: "commandes", libelle: "Bons de commande", href: "/tresorerie/bons-commande", icone: "ClipboardList", section: "facturation", module: "tresorerie" },

  { code: "registres", libelle: "Registres", href: "/tresorerie/registres", icone: "BookOpen", section: "registres", module: "tresorerie" },
  { code: "inventaire", libelle: "Inventaire physique", href: "/tresorerie/inventaire", icone: "Package", section: "registres", module: "tresorerie" },

  { code: "declarations", libelle: "Déclarations", href: "/tresorerie/declaration", icone: "FileSpreadsheet", section: "fiscalite", module: "tresorerie" },
  { code: "echeances", libelle: "Échéances", href: "/tresorerie/fiscalite", icone: "CalendarClock", section: "fiscalite", module: "tresorerie" },
  { code: "veille", libelle: "Veille juridique", href: "/tresorerie/veille", icone: "Scale", section: "fiscalite", module: "tresorerie" },

  { code: "statistiques", libelle: "Statistiques", href: "/tresorerie/statistiques", icone: "BarChart3", section: "pilotage", module: "tresorerie" },
  { code: "rapports", libelle: "Rapports", href: "/tresorerie/documentation", icone: "FileBarChart", section: "pilotage", module: "tresorerie" },
];

export async function construireNavigation(
  roles: string[] = []
): Promise<EntreeNav[]> {
  const modules = await listerModulesAvecEtat();
  const actif = new Map(modules.map((m) => [m.code, m.actif]));

  const entrees: EntreeNav[] = [
    {
      code: "accueil",
      libelle: "Vue d'ensemble",
      href: "/",
      icone: "LayoutDashboard",
      section: "general",
    },
  ];

  if (actif.get("tresorerie") && can(roles, "tresorerie", "lire")) {
    for (const s of SECTIONS_TRESORERIE) {
      entrees.push({
        code: s.code,
        libelle: s.libelle,
        href: s.href,
        icone: s.icone,
        section: s.section,
      });
    }
  }

  // Les autres modules du registre — la bibliothèque de documents, et le
  // socle d'administration. Ils gardent leur rangement propre.
  for (const m of modules) {
    if (m.code === "tresorerie") continue;
    if (!m.actif) continue;
    if (!can(roles, m.code, "lire")) continue;
    entrees.push({
      code: m.code,
      libelle: m.libelle,
      href: m.href,
      icone: m.icone,
      // La bibliothèque de documents se range avec le pilotage : on y vient
      // retrouver une pièce, pas en produire une.
      section: m.code === "documents" ? "pilotage" : m.section,
      sprint: m.sprint,
    });
  }

  return entrees;
}
