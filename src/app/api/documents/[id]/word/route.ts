import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { modeleRequis } from "@/modules/documents/catalogue";
import { DocumentModel } from "@/modules/documents/models";
import { exportableEnWord, structurePourWord, structureVersDocx } from "@/modules/documents/services/export-word";

/**
 * Version Word (.docx) d'un document émis, pour le retoucher. Mêmes droits
 * que le PDF : lecture du module porteur du modèle.
 */
export async function GET(_requete: Request, contexte: { params: Promise<{ id: string }> }) {
  const { id } = await contexte.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ erreur: "Identifiant invalide." }, { status: 400 });
  }
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await connectDb();
  const document = await DocumentModel.findById(id).select("modele reference donnees").lean();
  if (!document) {
    return NextResponse.json({ erreur: "Document introuvable." }, { status: 404 });
  }
  const modele = modeleRequis(document.modele);
  if (!can(session.user.roles, modele.module, "lire")) {
    return NextResponse.json({ erreur: "Accès refusé." }, { status: 403 });
  }
  // Un rapport déposé n'a pas de données à recomposer : on sert l'original.
  if (!exportableEnWord(document.modele) || (document.donnees as { depose?: boolean } | undefined)?.depose) {
    return NextResponse.json({ erreur: "Ce document ne s'exporte pas en Word." }, { status: 400 });
  }
  const octets = await structureVersDocx(structurePourWord(document.modele, document.donnees, document.reference));
  return new NextResponse(new Uint8Array(octets), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(document.reference)}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
