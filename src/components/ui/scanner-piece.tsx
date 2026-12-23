"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, ImagePlus, RotateCcw, ScanLine } from "lucide-react";
import { PDFDocument } from "pdf-lib";
import {
  filtreCouleur,
  filtreDocument,
  redresser,
  tailleRedressee,
  type Pixels,
  type Point,
} from "@/lib/redressement";
import { Panneau } from "@/components/ui/panneau";
import { Button } from "@/components/ui/button";

/**
 * Scanner de pièce, au téléphone comme à l'ordinateur.
 *
 * On photographie le papier (ou on choisit une photo), on ajuste les quatre
 * coins du doigt, et l'application redresse la perspective, blanchit le
 * papier et produit un PDF A4 — sans rien envoyer à un service extérieur :
 * tout le calcul se fait dans le navigateur.
 *
 * Une pièce de tiers (facture d'un fournisseur, quittance de la recette des
 * finances) reste une image : on la rend lisible, on ne la rend pas
 * modifiable.
 */

type Filtre = "document" | "couleur" | "original";

/** Les pixels calculés, en ImageData pour le canevas. */
function versImageData(p: Pixels): ImageData {
  return new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height);
}
const COTE_MAX = 1800; // la photo d'un téléphone fait 4000 px : inutile ici

export function ScannerPiece({
  surPdf,
  surImage,
  libelle = "Scanner",
  nomFichier = "piece-scannee",
  libelleValider = "Joindre le PDF",
}: {
  /** Reçoit le PDF prêt à déposer. */
  surPdf?: (fichier: File) => void | Promise<void>;
  /** Reçoit l'image redressée (JPEG), par exemple pour la lire (OCR). */
  surImage?: (jpeg: Blob) => void | Promise<void>;
  libelleValider?: string;
  libelle?: string;
  nomFichier?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [photo, setPhoto] = useState<Pixels | null>(null);
  const [coins, setCoins] = useState<Point[]>([]);
  const [etape, setEtape] = useState<"coins" | "rendu">("coins");
  const [filtre, setFiltre] = useState<Filtre>("document");
  const [rendu, setRendu] = useState<Pixels | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const champ = useRef<HTMLInputElement>(null);
  const champGalerie = useRef<HTMLInputElement>(null);

  function reinitialiser() {
    setPhoto(null);
    setCoins([]);
    setRendu(null);
    setEtape("coins");
    setErreur(null);
  }

  async function charger(fichier: File) {
    setErreur(null);
    const bitmap = await createImageBitmap(fichier);
    const echelle = Math.min(1, COTE_MAX / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * echelle);
    const h = Math.round(bitmap.height * echelle);
    const toile = document.createElement("canvas");
    toile.width = w;
    toile.height = h;
    const ctx = toile.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0, w, h);
    const image = ctx.getImageData(0, 0, w, h);
    setPhoto({ data: image.data, width: w, height: h });
    // Coins proposés : légèrement en retrait des bords de la photo.
    const m = 0.06;
    setCoins([
      { x: w * m, y: h * m },
      { x: w * (1 - m), y: h * m },
      { x: w * (1 - m), y: h * (1 - m) },
      { x: w * m, y: h * (1 - m) },
    ]);
    setEtape("coins");
  }

  const calculerRendu = useCallback(
    (f: Filtre) => {
      if (!photo || coins.length !== 4) return;
      let { largeur, hauteur } = tailleRedressee(coins);
      const echelle = Math.min(1, 1600 / Math.max(largeur, hauteur));
      largeur = Math.max(10, Math.round(largeur * echelle));
      hauteur = Math.max(10, Math.round(hauteur * echelle));
      const droit = redresser(photo, coins, largeur, hauteur);
      setRendu(f === "document" ? filtreDocument(droit) : f === "couleur" ? filtreCouleur(droit) : droit);
    },
    [photo, coins]
  );

  async function joindre() {
    if (!rendu) return;
    setEnCours(true);
    try {
      const toile = document.createElement("canvas");
      toile.width = rendu.width;
      toile.height = rendu.height;
      toile.getContext("2d")!.putImageData(versImageData(rendu), 0, 0);
      const jpeg = await new Promise<Blob>((ok, ko) =>
        toile.toBlob((b) => (b ? ok(b) : ko(new Error("Image illisible."))), "image/jpeg", 0.85)
      );
      if (surImage) await surImage(jpeg);
      if (!surPdf) {
        setOuvert(false);
        reinitialiser();
        return;
      }
      const pdf = await PDFDocument.create();
      const image = await pdf.embedJpg(await jpeg.arrayBuffer());
      // A4 (595 × 842 pt), image centrée et contenue, marges de 18 pt.
      const page = pdf.addPage([595.28, 841.89]);
      const s = Math.min((595.28 - 36) / image.width, (841.89 - 36) / image.height);
      page.drawImage(image, {
        x: (595.28 - image.width * s) / 2,
        y: (841.89 - image.height * s) / 2,
        width: image.width * s,
        height: image.height * s,
      });
      const octets = await pdf.save();
      const date = new Date().toISOString().slice(0, 10);
      await surPdf?.(new File([octets as BlobPart], `${nomFichier}-${date}.pdf`, { type: "application/pdf" }));
      setOuvert(false);
      reinitialiser();
    } catch (err) {
      setErreur(err instanceof Error ? err.message : String(err));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => setOuvert(true)}>
        <ScanLine size={14} aria-hidden /> {libelle}
      </Button>
      <Panneau
        ouvert={ouvert}
        fermer={() => {
          setOuvert(false);
          reinitialiser();
        }}
        titre="Scanner une pièce"
      >
        {/* Deux champs : l'appareil photo (capture) et la galerie. Sur téléphone,
            « capture » ouvre directement la caméra, sans accès aux photos. */}
        <input
          ref={champ}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void charger(f);
          }}
        />
        <input
          ref={champGalerie}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void charger(f);
          }}
        />
        {!photo ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => champ.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border px-4 py-8 text-sm text-muted-foreground transition-colors hover:bg-muted/50"
            >
              <Camera size={28} aria-hidden />
              <span className="font-medium text-foreground">Prendre une photo</span>
              <span className="text-xs">Posez le papier à plat, bien éclairé, sur un fond contrasté</span>
            </button>
            <button
              type="button"
              onClick={() => champGalerie.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium transition-colors hover:bg-muted/50"
            >
              <ImagePlus size={18} aria-hidden /> Choisir dans la galerie
            </button>
          </div>
        ) : etape === "coins" ? (
          <div className="space-y-3">
            <p className="text-[13px] text-muted-foreground">Placez les quatre points sur les coins du papier.</p>
            <EditeurCoins photo={photo} coins={coins} setCoins={setCoins} />
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={reinitialiser}>
                <RotateCcw size={14} aria-hidden /> Reprendre
              </Button>
              <Button
                type="button"
                size="sm"
                className="flex-1"
                onClick={() => {
                  try {
                    calculerRendu(filtre);
                    setEtape("rendu");
                  } catch (err) {
                    setErreur(err instanceof Error ? err.message : String(err));
                  }
                }}
              >
                Redresser
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Rendu">
              {(
                [
                  ["document", "Document"],
                  ["couleur", "Couleur"],
                  ["original", "Original"],
                ] as [Filtre, string][]
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={filtre === v}
                  onClick={() => {
                    setFiltre(v);
                    calculerRendu(v);
                  }}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                    filtre === v ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            {rendu ? <Apercu pixels={rendu} /> : null}
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setEtape("coins")}>
                Ajuster les coins
              </Button>
              <Button type="button" size="sm" className="flex-1" disabled={enCours} onClick={() => void joindre()}>
                <Check size={14} aria-hidden /> {enCours ? "Préparation…" : libelleValider}
              </Button>
            </div>
          </div>
        )}
        {erreur ? (
          <p role="alert" className="mt-3 rounded-md border border-danger/40 bg-danger/5 px-3 py-2 text-xs text-danger">
            {erreur}
          </p>
        ) : null}
      </Panneau>
    </>
  );
}

/** La photo, avec quatre poignées déplaçables (souris ou doigt). */
function EditeurCoins({
  photo,
  coins,
  setCoins,
}: {
  photo: Pixels;
  coins: Point[];
  setCoins: (c: Point[]) => void;
}) {
  const toile = useRef<HTMLCanvasElement>(null);
  const [actif, setActif] = useState<number | null>(null);

  useEffect(() => {
    const c = toile.current;
    if (!c) return;
    c.width = photo.width;
    c.height = photo.height;
    const ctx = c.getContext("2d")!;
    ctx.putImageData(versImageData(photo), 0, 0);
    if (coins.length !== 4) return;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.rect(0, 0, photo.width, photo.height);
    ctx.moveTo(coins[0].x, coins[0].y);
    [coins[3], coins[2], coins[1]].forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.closePath();
    ctx.fill("evenodd");
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(2, photo.width / 400);
    ctx.beginPath();
    coins.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.stroke();
  }, [photo, coins]);

  function position(e: React.PointerEvent): Point {
    const r = toile.current!.getBoundingClientRect();
    return {
      x: Math.min(photo.width, Math.max(0, ((e.clientX - r.left) / r.width) * photo.width)),
      y: Math.min(photo.height, Math.max(0, ((e.clientY - r.top) / r.height) * photo.height)),
    };
  }

  return (
    <div
      className="relative touch-none select-none overflow-hidden rounded-lg border border-border bg-muted"
      onPointerMove={(e) => {
        if (actif === null) return;
        const suivants = [...coins];
        suivants[actif] = position(e);
        setCoins(suivants);
      }}
      onPointerUp={() => setActif(null)}
      onPointerLeave={() => setActif(null)}
    >
      <canvas ref={toile} className="block h-auto w-full" />
      {coins.map((p, i) => (
        <button
          key={i}
          type="button"
          aria-label={`Coin ${["haut gauche", "haut droit", "bas droit", "bas gauche"][i]}`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setActif(i);
          }}
          style={{ left: `${(p.x / photo.width) * 100}%`, top: `${(p.y / photo.height) * 100}%` }}
          className="absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-primary/80 shadow-md active:cursor-grabbing"
        />
      ))}
    </div>
  );
}

function Apercu({ pixels }: { pixels: Pixels }) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = toile.current;
    if (!c) return;
    c.width = pixels.width;
    c.height = pixels.height;
    c.getContext("2d")!.putImageData(versImageData(pixels), 0, 0);
  }, [pixels]);
  return (
    <canvas
      ref={toile}
      aria-label="Aperçu de la pièce redressée"
      className="mx-auto block max-h-[55vh] w-auto max-w-full rounded-md border border-border bg-white shadow-sm"
    />
  );
}
