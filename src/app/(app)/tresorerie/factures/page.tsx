import { redirect } from "next/navigation";
import type { Types } from "mongoose";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { MandatModel } from "@/modules/core/models";
import {
  AvoirModel,
  FactureModel,
  FicheClientModel,
  MODES_PAIEMENT,
} from "@/modules/tresorerie/models";
import { ClientModel, ProjetModel } from "@/modules/base/models";
import { DocumentModel } from "@/modules/documents/models";
import { type FacturePourAvoir } from "@/modules/tresorerie/components/avoirs-facture";
import {
  FormulaireFacture,
  type ProjetAFacturer,
} from "@/modules/tresorerie/components/formulaire-facture";
import {
  NouvelleAffaire,
  type ClientConnu,
} from "@/modules/tresorerie/components/nouvelle-affaire";
import { etatFacturationProjet } from "@/modules/tresorerie/services/facturation-projet";
import {
  TableFactures,
  type FactureLigne,
} from "@/modules/tresorerie/components/table-factures";
import { PageHeader } from "@/components/ui/page-header";
import { netAPayerFacture } from "@/modules/tresorerie/services/fiscal";
import { StatCard } from "@/components/ui/stat-card";
import { BoutonPanneau } from "@/components/ui/bouton-panneau";
import { dt } from "@/lib/montants";
import { lienEmail, lienWhatsApp } from "@/lib/liens-contact";
import { getParametre } from "@/modules/core/services/parametrage";
import { AlerteDb } from "@/components/ui/alerte-db";

export const dynamic = "force-dynamic";

const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

export default async function FacturesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; statut?: string }>;
}) {
  const { q, statut: statutFiltre } = await searchParams;
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  const peutEcrire = can(session.user.roles, "tresorerie", "ecrire");

  let erreurDb: string | undefined;
  let factures: {
    _id: Types.ObjectId;
    numero: string;
    montantHT: number;
    tauxTVA: number;
    timbreFiscal?: number;
    emission: Date;
    echeance: Date;
    statut: string;
    projet: { _id?: unknown; nom: string; client?: { organisation?: string } | null } | null;
  }[] = [];
  let projets: { _id: unknown; nom: string; caSigne?: number | null }[] = [];
  let projetsAFacturer: ProjetAFacturer[] = [];
  let clientsConnus: ClientConnu[] = [];
  let pdfParFacture = new Map<string, string>();
  const avoirsParFacture = new Map<string, FacturePourAvoir["avoirs"]>();

  try {
    await connectDb();
    const mandatActif: { _id: Types.ObjectId } | null = await MandatModel.findOne({
      statut: "ACTIF",
    })
      .select("_id")
      .lean();
    if (mandatActif) {
      factures = (await FactureModel.find({ mandat: mandatActif._id })
        .sort({ emission: -1 })
        .populate({
          path: "projet",
          select: "nom client",
          populate: { path: "client", select: "organisation" },
        })
        .lean()) as unknown as typeof factures;
      clientsConnus = (
        await ClientModel.find({ mandat: mandatActif._id })
          .select("_id organisation")
          .sort({ organisation: 1 })
          .lean()
      ).map((c) => ({ id: String(c._id), organisation: c.organisation }));
      projets = (await ProjetModel.find({ mandat: mandatActif._id })
        .select("nom caSigne")
        .sort({ nom: 1 })
        .lean()) as unknown as typeof projets;

      const pdfs = await DocumentModel.find({
        modele: "FACTURE_CLIENT",
        objetType: "Facture",
        objetId: { $in: factures.map((f) => f._id) },
        statut: { $ne: "ANNULE" },
      })
        .select("_id objetId")
        .lean();
      pdfParFacture = new Map(
        pdfs.map((d) => [String(d.objetId), String(d._id)])
      );

      // Les avoirs de chaque facture : c'est leur somme, retranchée du
      // montant facturé, qui dit ce qu'il reste à créditer.
      const avoirs = await AvoirModel.find({
        facture: { $in: factures.map((f) => f._id) },
      })
        .sort({ emission: 1 })
        .lean();
      for (const a of avoirs) {
        const cle = String(a.facture);
        const liste = avoirsParFacture.get(cle) ?? [];
        liste.push({
          id: String(a._id),
          numero: a.numero,
          montantHT: a.montantHT,
          motif: a.motif,
          documentId: a.document ? String(a.document) : null,
        });
        avoirsParFacture.set(cle, liste);
      }

      // Ce qu'il reste à facturer, projet par projet. Le montant d'une
      // facture est déjà connu de l'application — le devis l'a chiffré, l'opportunité
      // signée l'a porté, le projet l'a recopié dans son CA signé : le
      // formulaire le propose au lieu de le faire retrouver.
      const lignesFactures = await FactureModel.find({
        mandat: mandatActif._id,
      })
        .select("_id projet montantHT")
        .lean();
      projetsAFacturer = projets.map((p) => {
        const sesFactures = lignesFactures.filter(
          (f) => String(f.projet) === String(p._id)
        );
        const sesIds = new Set(sesFactures.map((f) => String(f._id)));
        return {
          id: String(p._id),
          nom: p.nom,
          etat: etatFacturationProjet({
            caSigne: p.caSigne,
            facturesHT: sesFactures.map((f) => f.montantHT),
            avoirsHT: avoirs
              .filter((a) => sesIds.has(String(a.facture)))
              .map((a) => a.montantHT),
          }),
        };
      });
    }
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  // Coordonnées de facturation de chaque affaire, pour la relance en un clic.
  const projetIds = [...new Set(factures.map((f) => String(f.projet?._id ?? "")).filter(Boolean))];
  const fiches = projetIds.length
    ? await FicheClientModel.find({ projet: { $in: projetIds } })
        .select("projet contact email telephone")
        .lean()
        .catch(() => [])
    : [];
  const ficheParProjet = new Map(fiches.map((c) => [String(c.projet), c]));
  const structure = (await getParametre<string>("general.nomStructure").catch(() => "")) || "l'association";

  const maintenant = new Date();
  const lignes: FactureLigne[] = factures.map((f) => {
    const avoirsHT = (avoirsParFacture.get(String(f._id)) ?? []).reduce((s, a) => s + a.montantHT, 0);
    // Net à payer : TTC du HT non crédité, timbre compris (comme le PDF).
    const ttc = netAPayerFacture({ montantHT: f.montantHT, tauxTVA: f.tauxTVA, timbreFiscal: f.timbreFiscal, avoirsHT });
    // Entièrement créditée : plus rien à encaisser ni à relancer.
    const annulee = f.statut === "EMISE" && ttc === 0;
    const statut = annulee ? "ANNULEE" : f.statut;
    const echeance = new Date(f.echeance);
    return {
      id: String(f._id),
      numero: f.numero,
      client: f.projet?.client?.organisation ?? "—",
      projet: f.projet?.nom ?? "—",
      montantHT: f.montantHT,
      tauxTVA: f.tauxTVA,
      timbreFiscal: f.timbreFiscal ?? 1,
      ttc,
      emission: df.format(new Date(f.emission)),
      emissionISO: new Date(f.emission).toISOString(),
      echeance: df.format(echeance),
      echeanceISO: echeance.toISOString(),
      statut,
      enRetard: statut === "EMISE" && echeance < maintenant,
      documentId: pdfParFacture.get(String(f._id)) ?? null,
      emailClient: ficheParProjet.get(String(f.projet?._id ?? ""))?.email ?? null,
      relance: (() => {
        if (statut !== "EMISE") return null;
        const fiche = ficheParProjet.get(String(f.projet?._id ?? ""));
        if (!fiche) return null;
        const salut = fiche.contact ? `Bonjour ${fiche.contact},` : "Bonjour,";
        const texte = `${salut}\n\nSauf erreur de notre part, la facture ${f.numero} du ${df.format(new Date(f.emission))}, d'un montant de ${dt(ttc)}, reste à régler (échéance : ${df.format(echeance)}).\nPourriez-vous nous indiquer la date de règlement prévue ?\n\nCordialement,\n${structure}`;
        const email = lienEmail(fiche.email, `Facture ${f.numero} — rappel`, texte);
        const whatsapp = lienWhatsApp(fiche.telephone, texte);
        return email || whatsapp ? { email, whatsapp } : null;
      })(),
    };
  });

  const pourAvoirs: FacturePourAvoir[] = factures.map((f) => {
    const avoirs = avoirsParFacture.get(String(f._id)) ?? [];
    const credite = avoirs.reduce((s, a) => s + a.montantHT, 0);
    return {
      id: String(f._id),
      numero: f.numero,
      projet: f.projet?.nom ?? "—",
      montantHT: f.montantHT,
      tauxTVA: f.tauxTVA,
      reste: Math.round(Math.max(0, f.montantHT - credite) * 1000) / 1000,
      avoirs,
    };
  });

  const enAttente = lignes.filter((f) => f.statut === "EMISE");
  const totalEnAttente = enAttente.reduce((s, f) => s + f.ttc, 0);
  const totalEncaisse = lignes
    .filter((f) => f.statut === "PAYEE")
    .reduce((s, f) => s + f.ttc, 0);
  const retards = lignes.filter((f) => f.enRetard).length;

  const avoirsParId = Object.fromEntries(pourAvoirs.map((f) => [f.id, f]));

  return (
    <div>
      <PageHeader
        title="Factures"
        meta={`${lignes.length} facture${lignes.length > 1 ? "s" : ""}`}
        aide="Encaisser une facture enregistre l'opération correspondante au journal. Une facture émise se corrige par un avoir."
        actions={
          peutEcrire ? (
            <BoutonPanneau libelle="Nouvelle facture" ancre="nouvelle">
              <div className="space-y-6">
                {projetsAFacturer.length === 0 ? (
                  <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                    Aucune affaire à facturer sur cet exercice.
                  </p>
                ) : (
                  <FormulaireFacture projets={projetsAFacturer} />
                )}
                <div className="border-t border-border pt-4">
                  <NouvelleAffaire
                    clients={clientsConnus}
                    libelleBouton={
                      projetsAFacturer.length === 0 ? "Créer une affaire" : "Nouvelle affaire"
                    }
                  />
                </div>
              </div>
            </BoutonPanneau>
          ) : undefined
        }
      />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="À encaisser"
              value={dt(totalEnAttente)}
              hint={`${enAttente.length} facture${enAttente.length > 1 ? "s" : ""}`}
              principale
              href="/tresorerie/factures?statut=EMISE"
            />
            <StatCard
              label="Paiements en retard"
              value={retards}
              hint={retards ? "Le client n'a pas payé à l'échéance" : "Aucun"}
              alerte={retards > 0}
              href="/tresorerie/factures?statut=RETARD"
            />
            <StatCard label="Encaissé" value={dt(totalEncaisse)} hint="TTC" href="/tresorerie/factures?statut=PAYEE" />
            <StatCard label="Factures émises" value={lignes.length} href="/tresorerie/factures?statut=" />
          </div>

          <TableFactures
            recherche={q}
            filtresInitiaux={statutFiltre !== undefined ? { statut: statutFiltre } : undefined}
            factures={lignes}
            avoirs={avoirsParId}
            modesPaiement={MODES_PAIEMENT}
            peutEcrire={peutEcrire}
          />
        </div>
      )}
    </div>
  );
}
