import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Archive,
  Banknote,
  Building2,
  ChevronRight,
  Gift,
  Landmark,
  Users,
} from "lucide-react";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { exigerModuleActif } from "@/lib/autorisation";
import { dtArrondi } from "@/lib/montants";
import {
  ClientModel,
  CotisationModel,
  MandatModel,
  MembreModel,
} from "@/modules/core/models";
import {
  ChequeOuDetteModel,
  DonModel,
  FactureModel,
  FournisseurModel,
} from "@/modules/tresorerie/models";
import { PageHeader } from "@/components/ui/page-header";
import { AlerteDb } from "@/components/ui/alerte-db";

export const dynamic = "force-dynamic";

/**
 * Index des registres.
 *
 * Chaque carte donne le chiffre qui fait ouvrir le registre — combien de
 * créances, combien de cotisations manquent — plutôt qu'une phrase qui le
 * décrit. La description reste disponible au survol.
 */

type Registre = {
  href: string;
  titre: string;
  aide: string;
  icone: typeof Users;
  /** Le chiffre principal, puis le détail. */
  chiffre: string;
  detail: string;
  /** Quelque chose attend : le chiffre passe en couleur. */
  aTraiter?: boolean;
};

export default async function RegistresFinanciersPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  await exigerModuleActif("tresorerie");

  let registres: Registre[] = [];
  let erreurDb: string | undefined;

  try {
    await connectDb();
    const mandat = await MandatModel.findOne({ statut: "ACTIF" }).select("_id").lean();
    const filtre = mandat ? { mandat: mandat._id } : { _id: null };

    const [clients, factures, membres, cotisationsPayees, dons, fournisseurs, cheques] =
      await Promise.all([
        ClientModel.countDocuments(filtre),
        FactureModel.find({ ...filtre, statut: "EMISE" })
          .select("montantHT tauxTVA")
          .lean(),
        MembreModel.countDocuments(filtre),
        CotisationModel.countDocuments({ ...filtre, payee: true }),
        DonModel.find(filtre).select("montant").lean(),
        FournisseurModel.countDocuments(),
        ChequeOuDetteModel.find({ ...filtre, statut: "EN_COURS" })
          .select("montant")
          .lean(),
      ]);

    const creances = factures.reduce(
      (s, f) => s + f.montantHT * (1 + (f.tauxTVA ?? 0) / 100),
      0
    );
    const totalDons = dons.reduce((s, d) => s + (d.montant ?? 0), 0);
    const totalCheques = cheques.reduce((s, c) => s + (c.montant ?? 0), 0);
    const cotisationsManquantes = Math.max(0, membres - cotisationsPayees);

    registres = [
      {
        href: "/tresorerie/registres/clients",
        titre: "Registre des clients",
        aide: "Contrats, avenants et livrables par client.",
        icone: Users,
        chiffre: String(clients),
        detail: clients ? (clients > 1 ? "clients" : "client") : "Aucun client",
      },
      {
        href: "/tresorerie/registres/creances",
        titre: "Registre des créances",
        aide: "Factures émises et non encore encaissées, déduites des projets : rien à ressaisir.",
        icone: Landmark,
        chiffre: dtArrondi(creances),
        detail: `${factures.length} facture${factures.length > 1 ? "s" : ""} à encaisser`,
        aTraiter: factures.length > 0,
      },
      {
        href: "/tresorerie/registres/cotisations",
        titre: "Registre des cotisations",
        aide: "Cotisations de l'exercice, membre par membre.",
        icone: Banknote,
        chiffre: `${cotisationsPayees} / ${membres}`,
        detail: cotisationsManquantes
          ? `${cotisationsManquantes} en attente`
          : "Tous à jour",
        aTraiter: cotisationsManquantes > 0,
      },
      {
        href: "/tresorerie/registres/dons",
        titre: "Registre des aides, dons, donations et legs",
        aide: "Aides, dons, donations et legs, en numéraire ou en nature, d'origine publique ou privée, nationale ou étrangère.",
        icone: Gift,
        chiffre: dtArrondi(totalDons),
        detail: dons.length ? `${dons.length} don${dons.length > 1 ? "s" : ""}` : "Aucun don",
      },
      {
        href: "/tresorerie/registres/fournisseurs",
        titre: "Registre des fournisseurs",
        aide: "Matricule fiscal vérifié avant tout engagement, nature de la prestation, évaluation.",
        icone: Building2,
        chiffre: String(fournisseurs),
        detail: fournisseurs ? (fournisseurs > 1 ? "fournisseurs" : "fournisseur") : "Aucun fournisseur",
      },
      {
        href: "/tresorerie/registres/cheques-dettes",
        titre: "Registre des chèques et dettes",
        aide: "Chèques émis ou reçus en circulation, dettes et pénalités en cours.",
        icone: Archive,
        chiffre: dtArrondi(totalCheques),
        detail: cheques.length ? `${cheques.length} en cours` : "Rien en circulation",
        aTraiter: cheques.length > 0,
      },
    ];
  } catch (e) {
    erreurDb = e instanceof Error ? e.message : String(e);
  }

  return (
    <div>
      <PageHeader title="Registres" />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {registres.map((r) => {
            const Icone = r.icone;
            return (
              <Link
                key={r.href}
                href={r.href}
                title={r.aide}
                className="group flex items-center gap-4 rounded-xl border border-border bg-card p-5 transition-colors hover:border-foreground/20 hover:bg-muted/40"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors group-hover:text-foreground">
                  <Icone size={18} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-muted-foreground">{r.titre}</p>
                  <p
                    className={`mt-0.5 whitespace-nowrap text-xl font-semibold tabular-nums ${
                      r.aTraiter ? "text-primary" : ""
                    }`}
                  >
                    {r.chiffre}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{r.detail}</p>
                </div>
                <ChevronRight
                  size={16}
                  aria-hidden
                  className="shrink-0 text-muted-foreground/60 transition-colors group-hover:text-foreground"
                />
              </Link>
            );
          })}
        </div>
      )}

      <h2 className="mb-3 mt-8 text-sm font-semibold">Tenus automatiquement</h2>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {[
          ["/tresorerie/flux", "Journal des flux", "Chaque encaissement et décaissement, avec sa pièce."],
          ["/tresorerie/factures", "Registre des factures émises", "Numérotées sans trou, avec TVA et timbre."],
          ["/tresorerie/declaration", "Registre des factures reçues, des agios et des retenues", "Saisis mois par mois dans la déclaration ; certificats de retenue à la source."],
          ["/tresorerie/recus", "Registre des reçus", "Encaissements, cotisations et dons."],
          ["/tresorerie/inventaire", "Inventaire et amortissements", "Biens de l'association, état et valeur."],
        ].map(([href, titre, aide]) => (
          <li key={href}>
            <Link
              href={href}
              title={aide}
              className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm transition-colors hover:bg-muted/40"
            >
              <span className="min-w-0">{titre}</span>
              <ChevronRight size={15} aria-hidden className="shrink-0 text-muted-foreground/60" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
