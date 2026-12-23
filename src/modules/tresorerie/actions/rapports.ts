"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { connectDb } from "@/lib/db";
import { exigerModuleEtPermission } from "@/lib/autorisation";
import { journaliser } from "@/modules/core/services/journal";
import { MandatModel } from "@/modules/core/models";
import { DocumentModel } from "@/modules/documents/models";
import { prochaineSequence } from "@/modules/documents/models/Sequence";
import { cleSequence, formaterReference } from "@/modules/documents/services/numerotation";
import { enregistrerFichier } from "@/modules/documents/services/stockage";
import { libelleMois } from "@/modules/tresorerie/services/fiscal";

const MOIS = /^\d{4}-(0[1-9]|1[0-2])$/;

/** PDF (« %PDF- ») ou Word (archive zip contenant word/document.xml). */
function typeRapport(octets: Uint8Array): "pdf" | "docx" | null {
  if (String.fromCharCode(...octets.slice(0, 5)) === "%PDF-") return "pdf";
  if (octets[0] === 0x50 && octets[1] === 0x4b) {
    const debut = new TextDecoder("latin1").decode(octets.slice(0, Math.min(octets.length, 200_000)));
    if (debut.includes("word/")) return "docx";
  }
  return null;
}

/**
 * Dépose un rapport déjà rédigé (PDF ou Word) pour une période : il rejoint
 * la bibliothèque des documents à côté des rapports générés.
 */
export async function deposerRapport(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const session = await exigerModuleEtPermission("tresorerie", "ecrire");
  const donnees = z
    .object({
      mois: z.string().regex(MOIS),
      moisFin: z.string().regex(MOIS).optional(),
      titre: z.string().trim().min(3).max(120),
    })
    .parse({
      mois: formData.get("mois"),
      moisFin: formData.get("moisFin") || undefined,
      titre: formData.get("titre"),
    });
  const fichier = formData.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) return { ok: false, message: "Choisissez le fichier du rapport." };
  if (fichier.size > 10 * 1024 * 1024) return { ok: false, message: "Fichier trop volumineux (10 Mo au plus)." };
  const octets = new Uint8Array(await fichier.arrayBuffer());
  const type = typeRapport(octets);
  if (!type) return { ok: false, message: "Seuls les PDF et les documents Word (.docx) sont acceptés." };

  await connectDb();
  const mandat = await MandatModel.findOne({ statut: "ACTIF" }).select("_id annee").lean();
  if (!mandat) return { ok: false, message: "Aucun exercice actif." };
  const fin = donnees.moisFin && donnees.moisFin > donnees.mois ? donnees.moisFin : donnees.mois;
  const periode = fin === donnees.mois ? libelleMois(donnees.mois) : `${libelleMois(donnees.mois)} – ${libelleMois(fin)}`;

  const sequence = await prochaineSequence(cleSequence("RAPPORT_DEPOSE", mandat.annee));
  const formatee = formaterReference("RAPD-{seq:2}-{mandat}", { sequence, mandat: mandat.annee, code: "RAPPORT_DEPOSE" });
  let reference = formatee;
  for (let v = 2; await DocumentModel.exists({ reference }); v++) reference = `${formatee}-v${v}`;

  const { fichierId, tailleOctets } = await enregistrerFichier(`${reference}.${type}`, octets, {
    contentType: type === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    usage: "rapport-depose",
  });
  await DocumentModel.create({
    reference,
    modele: "RAPPORT_FINANCIER_MENSUEL",
    categorie: "RAPPORT",
    mandat: mandat._id,
    titre: donnees.titre,
    donnees: { depose: true, typeFichier: type, periode, nomOrigine: fichier.name.slice(0, 120) },
    statut: "EMIS",
    emisParNom: session.user?.name ?? undefined,
    fichierId,
    tailleOctets,
  });
  await journaliser(session, { action: "rapport.deposer", entite: "Document", details: `${reference} — ${periode}` });
  revalidatePath("/documents");
  return { ok: true, message: `${reference} déposé (${periode}).` };
}
