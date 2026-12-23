/**
 * Export Word (.docx) d'un document — pour le retoucher dans Word, LibreOffice
 * ou Google Docs (constats, pistes d'amélioration d'un rapport…).
 *
 * Le contenu vient de la même structure que le PDF : titres, paragraphes,
 * vrais tableaux modifiables, totaux, cases de signature. Les graphiques
 * deviennent des tableaux de valeurs, éditables eux aussi.
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import type { BlocDocument, StructureDocument } from "./structure";
import { construireRapportFinancierMensuel } from "./gabarits/rapport-financier-mensuel";
import { construireDeclarationMensuelle } from "./gabarits/declaration-mensuelle";
import { construireRecuCotisation } from "./gabarits/recu-cotisation";
import { construireRecuEncaissement } from "./gabarits/recu-encaissement";

const COULEUR = "2C4A7C";
const SANS_BORDURE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

const cellule = (texte: string, options: { gras?: boolean; fond?: string; droite?: boolean } = {}) =>
  new TableCell({
    shading: options.fond ? { type: ShadingType.CLEAR, color: "auto", fill: options.fond } : undefined,
    children: [
      new Paragraph({
        alignment: options.droite ? AlignmentType.RIGHT : AlignmentType.LEFT,
        children: [new TextRun({ text: texte, bold: options.gras, color: options.fond === COULEUR ? "FFFFFF" : undefined, size: 19 })],
      }),
    ],
  });

const tableau = (entete: string[] | null, lignes: string[][], droite: (i: number) => boolean) =>
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      ...(entete ? [new TableRow({ tableHeader: true, children: entete.map((t, i) => cellule(t, { gras: true, fond: COULEUR, droite: droite(i) })) })] : []),
      ...lignes.map((l, j) => new TableRow({ children: l.map((t, i) => cellule(t, { fond: j % 2 ? "F4F5F7" : undefined, droite: droite(i) })) })),
    ],
  });

function blocVersWord(b: BlocDocument): (Paragraph | Table)[] {
  switch (b.type) {
    case "paragraphe":
      return [new Paragraph({ children: [new TextRun({ text: b.texte, italics: b.italique })] })];
    case "section":
      return [new Paragraph({ text: b.titre, heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 80 } })];
    case "champs":
      return [tableau(null, b.items.map((i) => [i.label, i.valeur]), () => false)];
    case "tableau":
      return [tableau(b.colonnes.map((c) => c.libelle), b.lignes, (i) => b.colonnes[i]?.alignement === "droite")];
    case "total":
      return b.items.map(
        (i) =>
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [new TextRun({ text: `${i.label} : `, bold: i.fort }), new TextRun({ text: i.valeur, bold: true })],
          })
      );
    case "encadre":
      return [
        new Paragraph({
          border: { top: { style: BorderStyle.SINGLE, size: 4, color: COULEUR }, bottom: { style: BorderStyle.SINGLE, size: 4, color: COULEUR }, left: { style: BorderStyle.SINGLE, size: 4, color: COULEUR }, right: { style: BorderStyle.SINGLE, size: 4, color: COULEUR } },
          children: [...(b.titre ? [new TextRun({ text: `${b.titre} — `, bold: true })] : []), new TextRun(b.texte)],
        }),
      ];
    case "signatures":
      return [
        new Paragraph({ text: "" }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: { top: SANS_BORDURE, bottom: SANS_BORDURE, left: SANS_BORDURE, right: SANS_BORDURE, insideHorizontal: SANS_BORDURE, insideVertical: SANS_BORDURE },
          rows: [new TableRow({ children: b.cases.map((c) => cellule(`${c.role}${c.nom ? `\n${c.nom}` : ""}\n\n\n…………………………`, { gras: true })) })],
        }),
      ];
    case "espace":
      return [new Paragraph({ text: "" })];
    case "barres":
      return [
        ...(b.titre ? [new Paragraph({ children: [new TextRun({ text: b.titre, bold: true })], spacing: { before: 120 } })] : []),
        tableau(["Poste", "Montant"], b.items.map((i) => [i.libelle, `${i.texte}${i.alerte ? " (dépassement)" : ""}`]), (i) => i === 1),
      ];
  }
}

/** Structure de document → fichier .docx. */
export async function structureVersDocx(s: StructureDocument): Promise<Uint8Array> {
  const doc = new Document({
    creator: "Trésorerie",
    title: s.titre,
    styles: { default: { document: { run: { font: "Calibri", size: 21 } } } },
    sections: [
      {
        children: [
          new Paragraph({ text: s.titre, heading: HeadingLevel.HEADING_1 }),
          ...(s.sousTitre ? [new Paragraph({ children: [new TextRun({ text: s.sousTitre, color: "555555" })] })] : []),
          new Paragraph({ children: [new TextRun({ text: [s.reference, s.date].filter(Boolean).join(" · "), color: "777777", size: 18 })], spacing: { after: 200 } }),
          ...s.blocs.flatMap(blocVersWord),
        ],
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

/**
 * Modèles exportables en Word : la structure se reconstruit à partir de
 * l'instantané des données gardé à l'émission.
 */
const GABARITS: Record<string, (donnees: Record<string, unknown>, reference: string) => StructureDocument> = {
  RAPPORT_FINANCIER_MENSUEL: (d, reference) =>
    construireRapportFinancierMensuel({ ...(d as unknown as Parameters<typeof construireRapportFinancierMensuel>[0]), reference }),
  DECLARATION_MENSUELLE: (d, reference) =>
    construireDeclarationMensuelle({ ...(d as unknown as Parameters<typeof construireDeclarationMensuelle>[0]), reference }),
  RECU_COTISATION: (d, reference) => construireRecuCotisation({ ...(d as unknown as Parameters<typeof construireRecuCotisation>[0]), reference }),
  ...Object.fromEntries(
    ["RECU_DON", "RECU_PRODUIT", "RECU_JOB", "RECU_INTEGRATION", "RECU_DIVERS"].map((code) => [
      code,
      (d: Record<string, unknown>, reference: string) =>
        construireRecuEncaissement({ ...(d as unknown as Parameters<typeof construireRecuEncaissement>[0]), reference }),
    ])
  ),
};

export function exportableEnWord(modele: string): boolean {
  return modele in GABARITS;
}

/** Reconstruit la structure d'un document émis, pour l'export Word. */
export function structurePourWord(modele: string, donnees: unknown, reference: string): StructureDocument {
  const gabarit = GABARITS[modele];
  if (!gabarit) throw new Error(`Le modèle « ${modele} » ne s'exporte pas en Word.`);
  return gabarit((donnees ?? {}) as Record<string, unknown>, reference);
}
