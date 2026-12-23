import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { aPermission } from "@/lib/autorisation";
import { FluxTresorerieModel } from "@/modules/tresorerie/models";
import { lireFichier } from "@/modules/documents/services/stockage";

/** Pièce jointe d'une opération (PDF), pour qui peut lire la trésorerie. */
export async function GET(_req: Request, { params }: { params: Promise<{ fluxId: string }> }) {
  if (!(await aPermission("tresorerie", "lire"))) {
    return NextResponse.json({ erreur: "Accès refusé." }, { status: 403 });
  }
  const { fluxId } = await params;
  if (!Types.ObjectId.isValid(fluxId)) {
    return NextResponse.json({ erreur: "Pièce introuvable." }, { status: 404 });
  }
  await connectDb();
  const flux = await FluxTresorerieModel.findById(fluxId).select("pieceFichierId pieceNom").lean();
  if (!flux?.pieceFichierId) {
    return NextResponse.json({ erreur: "Pièce introuvable." }, { status: 404 });
  }
  const contenu = await lireFichier(flux.pieceFichierId as Types.ObjectId);
  return new NextResponse(new Uint8Array(contenu), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${encodeURIComponent(flux.pieceNom ?? "piece.pdf")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
