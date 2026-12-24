import { redirect } from "next/navigation";
import { Boxes, Coins, TrendingDown, AlertTriangle } from "lucide-react";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import {
  BienInventaireModel,
  CATEGORIES_BIEN,
  LIBELLES_CATEGORIE_BIEN,
  ETATS_BIEN,
  MOTIFS_MOUVEMENT,
  LIBELLES_MOTIF,
  LIBELLES_ETAT_BIEN,
  type BienInventaire,
} from "@/modules/tresorerie/models";
import {
  amortissementCumule,
  estTotalementAmorti,
  stockCourant,
  synthetiserInventaire,
  tauxAmortissement,
  valeurNetteComptable,
} from "@/modules/tresorerie/services/amortissement";
import {
  creerBien,
  enregistrerMouvement,
} from "@/modules/tresorerie/actions/inventaire";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { AlerteDb } from "@/components/ui/alerte-db";
import { BoutonPanneau } from "@/components/ui/bouton-panneau";
import { Champ, Liste } from "@/components/ui/champ";
import { dt } from "@/lib/montants";
import {
  TableauBiens,
  TableauMouvements,
  type LigneBien,
  type LigneMouvement,
} from "@/modules/tresorerie/components/tableaux-inventaire";

export const dynamic = "force-dynamic";

export const metadata = { title: "Inventaire physique" };

const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

export default async function InventairePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  const peutEcrire = can(session.user.roles, "tresorerie", "ecrire");

  let erreurDb: string | undefined;
  let biens: (BienInventaire & { _id: unknown })[] = [];
  try {
    await connectDb();
    biens = await BienInventaireModel.find()
      .sort({ categorie: 1, reference: 1 })
      .lean<(BienInventaire & { _id: unknown })[]>();
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  const synthese = synthetiserInventaire(biens);
  const aujourdhui = new Date().toISOString().slice(0, 10);

  // Lignes déjà calculées pour les tableaux (composants client).
  const lignesBiens: LigneBien[] = biens.map((b) => ({
    id: String(b._id),
    reference: b.reference,
    designation: b.designation,
    categorie: b.categorie,
    categorieLibelle:
      LIBELLES_CATEGORIE_BIEN[b.categorie as keyof typeof LIBELLES_CATEGORIE_BIEN] ?? b.categorie,
    etatLibelle: LIBELLES_ETAT_BIEN[b.etat as keyof typeof LIBELLES_ETAT_BIEN] ?? "",
    localisation: b.localisation ?? "",
    acquisition: df.format(new Date(b.dateAcquisition)),
    acquisitionISO: new Date(b.dateAcquisition).toISOString().slice(0, 10),
    stock: stockCourant(b),
    valeurUnitaire: b.valeurUnitaire ?? 0,
    duree: b.dureeAmortissementAnnees ?? null,
    taux: tauxAmortissement(b.dureeAmortissementAnnees),
    amortiCumule: amortissementCumule(b),
    totalementAmorti: estTotalementAmorti(b),
    vnc: valeurNetteComptable(b),
  }));

  const lignesMouvements: LigneMouvement[] = biens.flatMap((b) =>
    (b.mouvements ?? []).map((m, i) => ({
      cle: `${String(b._id)}-${i}`,
      date: df.format(new Date(m.date)),
      dateISO: new Date(m.date).toISOString(),
      bien: b.reference,
      designation: b.designation,
      motif: m.motif,
      motifLibelle: LIBELLES_MOTIF[m.motif as keyof typeof LIBELLES_MOTIF] ?? m.motif,
      reference: m.reference ?? "",
      quantite: m.quantite,
      beneficiaire: m.beneficiaire ?? "",
    }))
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventaire physique"
        aide="Biens de l'association, amortissement linéaire et fiches de sortie. Le stock se déduit des mouvements."
        actions={
          peutEcrire ? (
            <>
              {biens.length > 0 ? (
                <BoutonPanneau libelle="Fiche de sortie" titre="Fiche de prélèvement" variante="outline" ancre="sortie">
                  <MouvementForm biens={biens} />
                </BoutonPanneau>
              ) : null}
              <BoutonPanneau libelle="Nouveau bien" ancre="nouveau">
                <form action={creerBien} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Champ libelle="Référence">
                      <Input name="reference" required className="font-mono" />
                    </Champ>
                    <Champ libelle="Catégorie">
                      <Liste name="categorie" defaultValue="AUTRE">
                        {CATEGORIES_BIEN.map((c) => (
                          <option key={c} value={c}>
                            {LIBELLES_CATEGORIE_BIEN[c]}
                          </option>
                        ))}
                      </Liste>
                    </Champ>
                  </div>
                  <Champ libelle="Désignation">
                    <Input name="designation" required />
                  </Champ>
                  <div className="grid grid-cols-2 gap-3">
                    <Champ libelle="Quantité">
                      <Input name="quantiteInitiale" type="number" min={0} required defaultValue={1} className="tabular-nums" />
                    </Champ>
                    <Champ libelle="Valeur unitaire (DT)">
                      <Input name="valeurUnitaire" type="number" min={0} step="0.001" required className="tabular-nums" />
                    </Champ>
                    <Champ libelle="Acquis le">
                      <Input name="dateAcquisition" type="date" required defaultValue={aujourdhui} />
                    </Champ>
                    <Champ libelle="État">
                      <Liste name="etat" defaultValue="BON">
                        {ETATS_BIEN.map((e) => (
                          <option key={e} value={e}>
                            {LIBELLES_ETAT_BIEN[e]}
                          </option>
                        ))}
                      </Liste>
                    </Champ>
                  </div>
                  <Champ
                    libelle="Durée d'amortissement (années)"
                    aide="0 pour un consommable ou un goodies. Le taux annuel se calcule : 100 / durée."
                  >
                    <Input name="dureeAmortissementAnnees" type="number" min={0} max={50} defaultValue={0} className="tabular-nums" />
                  </Champ>
                  <Champ libelle="Localisation" facultatif>
                    <Input name="localisation" />
                  </Champ>
                  <Button type="submit" className="w-full">
                    Ajouter à l&apos;inventaire
                  </Button>
                </form>
              </BoutonPanneau>
            </>
          ) : null
        }
      />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Valeur nette comptable"
              value={dt(synthese.valeurNetteTotale)}
              hint={`${dt(synthese.amortissementCumuleTotal)} amortis`}
              icon={<TrendingDown size={18} />}
              principale
            />
            <StatCard
              label="Valeur brute"
              value={dt(synthese.valeurBruteTotale)}
              hint="Prix d'acquisition du stock"
              icon={<Coins size={18} />}
            />
            <StatCard
              label="Références"
              value={synthese.nbBiens}
              hint={`${synthese.nbReferencesEnRupture} en rupture`}
              icon={<Boxes size={18} href="/tresorerie/inventaire?stock=rupture"
              />}
            />
            <StatCard
              label="Durées manquantes"
              value={synthese.nbSansDuree}
              hint={`${synthese.nbTotalementAmortis} totalement amorti${synthese.nbTotalementAmortis > 1 ? "s" : ""}`}
              icon={<AlertTriangle size={18} />}
              alerte={synthese.nbSansDuree > 0}
            />
          </div>

          {synthese.nbSansDuree > 0 ? (
            <p
              className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-[13px]"
              title="L'audit demande des durées cohérentes avec la nature et la durée réelle d'utilisation des biens. Laissez 0 uniquement pour les consommables et goodies."
            >
              {synthese.nbSansDuree} bien{synthese.nbSansDuree > 1 ? "s" : ""} sans durée d&apos;amortissement
            </p>
          ) : null}

          <TableauBiens
            biens={lignesBiens}
            categories={CATEGORIES_BIEN.map((c) => ({ valeur: c, libelle: LIBELLES_CATEGORIE_BIEN[c] }))}
          />

          {lignesMouvements.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-base font-semibold">Mouvements</h2>
              <TableauMouvements
                mouvements={lignesMouvements}
                motifs={MOTIFS_MOUVEMENT.map((m) => ({ valeur: m, libelle: LIBELLES_MOTIF[m] }))}
              />
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Formulaire de mouvement — extrait pour garder la page lisible. */
function MouvementForm({
  biens,
}: {
  biens: (BienInventaire & { _id: unknown })[];
}) {
  return (
    <form
      action={async (formData: FormData) => {
        "use server";
        const id = String(formData.get("bienId"));
        await enregistrerMouvement(id, formData);
      }}
      className="space-y-4"
    >
      <label className="block space-y-1.5 text-[13px] font-medium">
        Bien
        <select
          name="bienId"
          required
          className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm font-normal"
        >
          {biens.map((b) => (
            <option key={String(b._id)} value={String(b._id)}>
              {b.reference} — {b.designation} ({stockCourant(b)} u.)
            </option>
          ))}
        </select>
      </label>

      <label className="block space-y-1.5 text-[13px] font-medium">
        Motif
        <select
          name="motif"
          required
          defaultValue="SORTIE_PROJET"
          className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm font-normal"
        >
          {MOTIFS_MOUVEMENT.map((m) => (
            <option key={m} value={m}>
              {LIBELLES_MOTIF[m]}
            </option>
          ))}
        </select>
      </label>

      <Champ
        libelle="Quantité"
        aide="Le sens se déduit du motif : une sortie décrémente le stock. Pour une régularisation, un nombre négatif est accepté."
      >
        <Input name="quantite" type="number" required defaultValue={1} className="tabular-nums" />
      </Champ>
      <Champ libelle="Bénéficiaire" facultatif>
        <Input name="beneficiaire" />
      </Champ>
      <Champ libelle="Projet ou événement" facultatif>
        <Input name="reference" />
      </Champ>
      <Champ libelle="Commentaire" facultatif>
        <Input name="commentaire" />
      </Champ>
      <Button type="submit" className="w-full">
        Enregistrer le mouvement
      </Button>
    </form>
  );
}
