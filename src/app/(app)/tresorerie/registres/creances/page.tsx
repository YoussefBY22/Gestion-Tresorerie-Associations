import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Landmark } from "lucide-react";
import type { Types } from "mongoose";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { exigerModuleActif } from "@/lib/autorisation";
import { MandatModel } from "@/modules/core/models";
import { ProjetModel } from "@/modules/base/models";
import { ClientModel } from "@/modules/base/models";
import { AvoirModel, FactureModel } from "@/modules/tresorerie/models";
import { netAPayerFacture } from "@/modules/tresorerie/services/fiscal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { AlerteDb } from "@/components/ui/alerte-db";
import { dt } from "@/lib/montants";
import {
  TableauCreances,
  type LigneCreance,
} from "@/modules/tresorerie/components/tableau-creances";

export const dynamic = "force-dynamic";


/**
 * Registre des créances — sommes facturées non encore encaissées.
 *
 * Le classeur en faisait un registre à ressaisir à la main (« Solde restant
 * identifié en fin d'exercice » — une estimation, pas un calcul). Ici, une
 * créance EST une facture émise non payée : rien à tenir à part (ADR-010).
 */
export default async function RegistreCreancesPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  await exigerModuleActif("tresorerie");


  let erreurDb: string | undefined;
  let lignes: LigneCreance[] = [];

  try {
    await connectDb();
    const mandat: { _id: Types.ObjectId } | null = await MandatModel.findOne({
      statut: "ACTIF",
    })
      .select("_id")
      .lean();

    if (mandat) {
      const factures = await FactureModel.find({
        mandat: mandat._id,
        statut: "EMISE",
      })
        .select("_id projet numero montantHT tauxTVA timbreFiscal echeance")
        .lean();
      // Avoirs : une créance entièrement créditée n'en est plus une.
      const avoirsParFacture = new Map<string, number>();
      for (const a of await AvoirModel.find({ facture: { $in: factures.map((f) => f._id) } })
        .select("facture montantHT")
        .lean()) {
        avoirsParFacture.set(String(a.facture), (avoirsParFacture.get(String(a.facture)) ?? 0) + a.montantHT);
      }

      const projetIds = [...new Set(factures.map((f) => String(f.projet)))];
      const projets = await ProjetModel.find({ _id: { $in: projetIds } })
        .select("_id nom client")
        .lean();
      const clientIds = [...new Set(projets.map((p) => String(p.client)))];
      const clients = await ClientModel.find({ _id: { $in: clientIds } })
        .select("_id organisation")
        .lean();
      const nomClient = new Map(clients.map((c) => [String(c._id), c.organisation]));
      const projetParId = new Map(projets.map((p) => [String(p._id), p]));

      const maintenant = new Date();
      lignes = factures.map((f) => {
        const projet = projetParId.get(String(f.projet));
        const montantTTC = netAPayerFacture({
          montantHT: f.montantHT,
          tauxTVA: f.tauxTVA,
          timbreFiscal: f.timbreFiscal,
          avoirsHT: avoirsParFacture.get(String(f._id)) ?? 0,
        });
        return {
          id: String(f._id),
          client: projet ? (nomClient.get(String(projet.client)) ?? "Client inconnu") : "Client inconnu",
          projet: projet?.nom ?? "Projet inconnu",
          numero: f.numero,
          montantTTC,
          echeance: new Date(f.echeance).toISOString().slice(0, 10),
          enRetard: new Date(f.echeance).getTime() < maintenant.getTime(),
        };
      });
    }
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  // Une facture entièrement annulée par avoir n'est plus une créance.
  lignes = lignes.filter((l) => l.montantTTC > 0);
  const total = lignes.reduce((s, l) => s + l.montantTTC, 0);
  const enRetard = lignes.filter((l) => l.enRetard).length;

  return (
    <div>
      <PageHeader
        title="Registre des créances"
        aide="Rien ne se saisit ici : chaque ligne est une facture émise non encore encaissée. Elle se corrige ou s'encaisse depuis les factures, et sort du registre une fois réglée."
        retour={{ href: "/tresorerie/registres", libelle: "Registres" }}
        actions={
          <Link
            href="/tresorerie/factures"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted"
          >
            Factures
            <ArrowUpRight size={14} aria-hidden />
          </Link>
        }
      />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="À encaisser"
              value={dt(total)}
              icon={<Landmark size={18} />}
              principale
            />
            <StatCard label="Factures" value={lignes.length} href="/tresorerie/registres/creances?etat="
              />
            <StatCard label="En retard" value={enRetard} alerte={enRetard > 0} href="/tresorerie/registres/creances?etat=retard"
              />
          </div>

          {/*
            Ce registre ne se saisit pas : une créance EST une facture émise
            non payée (ADR-010). La corriger ici ferait une seconde vérité qui
            divergerait de la facture dès le premier avenant — on renvoie donc
            à la pièce d'origine.
          */}
          <TableauCreances lignes={lignes} />
        </>
      )}
    </div>
  );
}
