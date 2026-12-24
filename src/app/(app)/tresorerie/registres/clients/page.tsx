import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import type { Types } from "mongoose";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { exigerModuleActif } from "@/lib/autorisation";
import { MandatModel } from "@/modules/core/models";
import { ClientModel } from "@/modules/base/models";
import { ProjetModel } from "@/modules/base/models";
import { DocumentModel } from "@/modules/documents/models";
import { AvoirModel, FactureModel, FicheClientModel } from "@/modules/tresorerie/models";
import { netAPayerFacture } from "@/modules/tresorerie/services/fiscal";
import {
  TableauClients,
  type LigneClient,
} from "@/modules/tresorerie/components/tableau-clients";
import {
  NouvelleAffaire,
  type ClientConnu,
} from "@/modules/tresorerie/components/nouvelle-affaire";
import { PageHeader } from "@/components/ui/page-header";
import { AlerteDb } from "@/components/ui/alerte-db";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

/**
 * Registre des clients — vue trésorerie.
 *
 * Ne remontent ici que le contrat de projet et le bon de livraison d'un
 * projet client — jamais le cahier des charges ni l'enquête de satisfaction,
 * qui restent du ressort des Projets et de la RH. Ce n'est pas un filtre
 * appliqué après coup : la requête ne va chercher que `CONTRAT_PROJET` et
 * `BON_LIVRAISON` (liste blanche), rien d'autre.
 *
 * Les colonnes du Trésorier (contact de facturation, tranches, pièces de
 * paiement) vivent à part, dans `FicheClient` : elles n'existent nulle part
 * ailleurs et n'ont aucune raison de remonter dans le CRM.
 */
export default async function RegistreClientsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  await exigerModuleActif("tresorerie");
  const peutEcrire = can(session.user.roles, "tresorerie", "ecrire");

  type PiecesProjet = {
    projetId: string;
    contrat: { id: string; reference: string } | null;
    livrable: { id: string; reference: string } | null;
  };

  let erreurDb: string | undefined;
  let lignes: LigneClient[] = [];
  let dossiers: PiecesProjet[] = [];
  let clientsConnus: ClientConnu[] = [];

  try {
    await connectDb();
    const mandat: { _id: Types.ObjectId } | null = await MandatModel.findOne({
      statut: "ACTIF",
    })
      .select("_id")
      .lean();

    if (mandat) {
      const [clients, projets] = await Promise.all([
        ClientModel.find({ mandat: mandat._id })
          .select("_id organisation")
          .lean(),
        ProjetModel.find({ mandat: mandat._id })
          .select("_id nom statut caSigne client")
          .lean(),
      ]);

      const projetIds = projets.map((p) => p._id);
      const [documents, factures, fiches] = await Promise.all([
        DocumentModel.find({
          objetType: "Projet",
          objetId: { $in: projetIds },
          modele: { $in: ["CONTRAT_PROJET", "BON_LIVRAISON"] },
          statut: { $ne: "ANNULE" },
        })
          .select("_id reference modele objetId")
          .lean(),
        FactureModel.find({ projet: { $in: projetIds } })
          .select("_id projet montantHT tauxTVA timbreFiscal statut")
          .lean(),
        FicheClientModel.find({ projet: { $in: projetIds } }).lean(),
      ]);

      const avoirsParFacture = new Map<string, number>();
      for (const a of await AvoirModel.find({ facture: { $in: factures.map((f) => f._id) } }).select("facture montantHT").lean()) {
        avoirsParFacture.set(String(a.facture), (avoirsParFacture.get(String(a.facture)) ?? 0) + a.montantHT);
      }
      const nomClient = new Map(
        clients.map((c) => [String(c._id), c.organisation])
      );
      clientsConnus = clients
        .map((c) => ({ id: String(c._id), organisation: c.organisation }))
        .sort((a, b) => a.organisation.localeCompare(b.organisation, "fr"));
      const ficheParProjet = new Map(
        fiches.map((f) => [String(f.projet), f])
      );

      lignes = projets.map((p) => {
        const fiche = ficheParProjet.get(String(p._id));
        // La créance est ce qui reste dû : les factures émises et non encore
        // encaissées, TTC. Elle se déduit, elle ne se saisit pas — sans quoi
        // elle contredirait le journal au premier encaissement.
        const impayees = factures.filter(
          (f) => String(f.projet) === String(p._id) && f.statut === "EMISE"
        );
        // Net à payer de chaque facture : timbre compris, avoirs déduits (comme le PDF).
        const creance =
          Math.round(
            impayees.reduce(
              (s, f) =>
                s +
                netAPayerFacture({
                  montantHT: f.montantHT,
                  tauxTVA: f.tauxTVA,
                  timbreFiscal: f.timbreFiscal,
                  avoirsHT: avoirsParFacture.get(String(f._id)) ?? 0,
                }),
              0
            ) * 1000
          ) / 1000;

        return {
          projetId: String(p._id),
          client: nomClient.get(String(p.client)) ?? "Client inconnu",
          projet: p.nom,
          statut: p.statut,
          caSigne: p.caSigne ?? null,
          creance,
          contact: fiche?.contact ?? "",
          email: fiche?.email ?? "",
          telephone: fiche?.telephone ?? "",
          adresse: fiche?.adresse ?? "",
          matriculeFiscal: fiche?.matriculeFiscal ?? "",
          tranche1: fiche?.tranche1 ?? null,
          tranche2: fiche?.tranche2 ?? null,
          notes: fiche?.notes ?? "",
          aFiche: Boolean(fiche),
          pieces: (fiche?.justificatifs ?? []).map((j) => ({
            id: String(j._id),
            nom: j.nomFichier ?? "Pièce",
            libelle: j.libelle ?? "",
          })),
        };
      });

      dossiers = projets.map((p) => {
        const docs = documents.filter(
          (d) => String(d.objetId) === String(p._id)
        );
        const contrat = docs.find((d) => d.modele === "CONTRAT_PROJET");
        const livrable = docs.find((d) => d.modele === "BON_LIVRAISON");
        return {
          projetId: String(p._id),
          contrat: contrat
            ? { id: String(contrat._id), reference: contrat.reference }
            : null,
          livrable: livrable
            ? { id: String(livrable._id), reference: livrable.reference }
            : null,
        };
      });
    }
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  // Contrat et livrable émis rejoignent la ligne de leur projet.
  const dossierParProjet = new Map(dossiers.map((d) => [d.projetId, d]));
  lignes = lignes.map((l) => ({
    ...l,
    contrat: dossierParProjet.get(l.projetId)?.contrat ?? null,
    livrable: dossierParProjet.get(l.projetId)?.livrable ?? null,
  }));

  return (
    <div>
      <PageHeader
        title="Registre des clients"
        meta={lignes.length ? `${lignes.length} affaire${lignes.length > 1 ? "s" : ""}` : undefined}
        aide="Une affaire par ligne : son client, son montant convenu, ce qui reste dû. Le reste dû se déduit des factures."
        retour={{ href: "/tresorerie/registres", libelle: "Registres" }}
        actions={
          peutEcrire && lignes.length > 0 ? (
            <NouvelleAffaire clients={clientsConnus} />
          ) : null
        }
      />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : lignes.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-10 text-center">
          <EmptyState
            icon={<Users size={28} />}
            title="Aucune affaire sur cet exercice"
            description="Une affaire, c'est un client et un projet facturable."
          />
          {peutEcrire ? (
            <NouvelleAffaire
              clients={clientsConnus}
              libelleBouton="Créer la première affaire"
            />
          ) : null}
        </div>
      ) : (
        <TableauClients lignes={lignes} peutEcrire={peutEcrire} />
      )}
    </div>
  );
}
