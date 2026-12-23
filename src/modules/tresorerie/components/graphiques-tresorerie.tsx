"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { court, dt, dtSigne } from "@/lib/montants";

/**
 * Graphiques du tableau de bord.
 *
 * Dessinés en SVG, mesurés à la largeur réelle du conteneur. Un `viewBox`
 * étiré (`preserveAspectRatio="none"`) aurait été plus court à écrire, mais
 * il déforme le texte des axes et transforme les points en ovales.
 *
 * Aucune bibliothèque : deux graphiques ne justifient pas 100 ko de
 * dépendance, et l'application doit rester légère sur un poste modeste.
 */

function useLargeur<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [largeur, setLargeur] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLargeur(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, largeur] as const;
}

/** Bornes d'axe arrondies, pour que les graduations tombent sur des chiffres ronds. */
function graduations(min: number, max: number, n = 4): number[] {
  if (min === max) {
    const ecart = Math.abs(max) || 1;
    min -= ecart / 2;
    max += ecart / 2;
  }
  const brut = (max - min) / n;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((m) => m * puissance).find((p) => p >= brut) ?? brut;
  const bas = Math.floor(min / pas) * pas;
  const haut = Math.ceil(max / pas) * pas;
  const g: number[] = [];
  for (let v = bas; v <= haut + pas / 2; v += pas) g.push(Math.round(v * 1000) / 1000);
  return g;
}

const MOIS_COURT = new Intl.DateTimeFormat("fr-FR", { month: "short" });
const DATE_LONGUE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });

/* ------------------------------------------------------------------ */
/* Courbe du solde                                                     */
/* ------------------------------------------------------------------ */

export function CourbeSolde({
  points,
  seuil,
  hauteur = 220,
}: {
  /** Dates en ISO : la frontière serveur → client ne transporte pas de Date. */
  points: { date: string; solde: number }[];
  /** Seuil d'alerte de trésorerie, tracé en pointillés. */
  seuil?: number | null;
  hauteur?: number;
}) {
  const [ref, largeur] = useLargeur<HTMLDivElement>();
  const [survol, setSurvol] = useState<number | null>(null);

  const geo = useMemo(() => {
    if (largeur === 0 || points.length === 0) return null;
    const marge = { haut: 12, bas: 24, gauche: 48, droite: 12 };
    const l = largeur - marge.gauche - marge.droite;
    const h = hauteur - marge.haut - marge.bas;
    const valeurs = points.map((p) => p.solde);
    if (seuil != null) valeurs.push(seuil);
    const g = graduations(Math.min(0, ...valeurs), Math.max(...valeurs));
    const yMin = g[0];
    const yMax = g[g.length - 1];
    const x = (i: number) =>
      marge.gauche + (points.length === 1 ? l / 2 : (i / (points.length - 1)) * l);
    const y = (v: number) => marge.haut + h - ((v - yMin) / (yMax - yMin || 1)) * h;
    const ligne = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.solde)}`).join("");
    const aire = `${ligne}L${x(points.length - 1)},${marge.haut + h}L${x(0)},${marge.haut + h}Z`;

    // Une étiquette de mois à chaque changement de mois, au premier point
    // qui y tombe — pas une étiquette par point, illisible à 50 points.
    const mois: { x: number; libelle: string }[] = [];
    let precedent = "";
    points.forEach((p, i) => {
      const d = new Date(p.date);
      const cle = `${d.getFullYear()}-${d.getMonth()}`;
      if (cle !== precedent) {
        mois.push({ x: x(i), libelle: MOIS_COURT.format(d).replace(".", "") });
        precedent = cle;
      }
    });
    // Moins d'une étiquette tous les 44 px se chevaucherait : on en saute.
    const pasMois = Math.max(1, Math.ceil((mois.length * 44) / l));

    return { marge, l, h, g, x, y, ligne, aire, mois: mois.filter((_, i) => i % pasMois === 0) };
  }, [largeur, points, seuil, hauteur]);

  function survoler(e: React.MouseEvent<SVGSVGElement>) {
    if (!geo || points.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left - geo.marge.gauche;
    const i = Math.round((px / geo.l) * (points.length - 1));
    setSurvol(Math.max(0, Math.min(points.length - 1, i)));
  }

  const actif = survol ?? points.length - 1;
  const p = points[actif];

  return (
    <div ref={ref} className="relative w-full" style={{ height: hauteur }}>
      {geo ? (
        <svg
          width={largeur}
          height={hauteur}
          onMouseMove={survoler}
          onMouseLeave={() => setSurvol(null)}
          role="img"
          aria-label={`Évolution du solde, ${points.length} points`}
          className="block"
        >
          <defs>
            <linearGradient id="aire-solde" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.16} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
            </linearGradient>
          </defs>

          {geo.g.map((v) => (
            <g key={v}>
              <line
                x1={geo.marge.gauche}
                x2={largeur - geo.marge.droite}
                y1={geo.y(v)}
                y2={geo.y(v)}
                stroke="var(--border)"
                strokeOpacity={0.6}
              />
              <text
                x={geo.marge.gauche - 8}
                y={geo.y(v)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {court(v)}
              </text>
            </g>
          ))}

          {seuil != null ? (
            <g>
              <line
                x1={geo.marge.gauche}
                x2={largeur - geo.marge.droite}
                y1={geo.y(seuil)}
                y2={geo.y(seuil)}
                stroke="var(--muted-foreground)"
                strokeDasharray="4 4"
                strokeOpacity={0.7}
              />
              <text
                x={largeur - geo.marge.droite}
                y={geo.y(seuil) - 6}
                textAnchor="end"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                Seuil {court(seuil)}
              </text>
            </g>
          ) : null}

          <path d={geo.aire} fill="url(#aire-solde)" />
          <path
            d={geo.ligne}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {geo.mois.map((m) => (
            <text
              key={m.x}
              x={m.x}
              y={hauteur - 6}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              {m.libelle}
            </text>
          ))}

          {/* Repère : le point survolé, ou le solde du jour. */}
          {survol != null ? (
            <line
              x1={geo.x(actif)}
              x2={geo.x(actif)}
              y1={geo.marge.haut}
              y2={geo.marge.haut + geo.h}
              stroke="var(--muted-foreground)"
              strokeOpacity={0.35}
            />
          ) : null}
          <circle
            cx={geo.x(actif)}
            cy={geo.y(p.solde)}
            r={4.5}
            fill="var(--card)"
            stroke="var(--primary)"
            strokeWidth={2}
          />
        </svg>
      ) : null}

      {geo && survol != null ? (
        <div
          className="pointer-events-none absolute z-10 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs shadow-md"
          style={{
            left: Math.min(Math.max(geo.x(actif) - 70, 0), largeur - 140),
            top: Math.max(geo.y(p.solde) - 56, 0),
            width: 140,
          }}
        >
          <p className="text-muted-foreground">{DATE_LONGUE.format(new Date(p.date))}</p>
          <p className="font-medium tabular-nums">{dt(p.solde)}</p>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Entrées et sorties par mois                                         */
/* ------------------------------------------------------------------ */

export function BarresFlux({
  mois,
  moisCourant,
  hauteur = 200,
}: {
  mois: { mois: string; entrees: number; sorties: number }[];
  /** `AAAA-MM` du mois en cours, mis en avant. */
  moisCourant?: string;
  hauteur?: number;
}) {
  const [ref, largeur] = useLargeur<HTMLDivElement>();
  const [survol, setSurvol] = useState<number | null>(null);

  const geo = useMemo(() => {
    if (largeur === 0 || mois.length === 0) return null;
    const marge = { haut: 8, bas: 22, gauche: 40, droite: 4 };
    const l = largeur - marge.gauche - marge.droite;
    const h = hauteur - marge.haut - marge.bas;
    const max = Math.max(1, ...mois.flatMap((m) => [m.entrees, m.sorties]));
    const g = graduations(0, max, 3);
    const yMax = g[g.length - 1];
    const colonne = l / mois.length;
    const barre = Math.min(14, Math.max(4, colonne * 0.28));
    const ecart = Math.min(4, barre * 0.3);
    const y = (v: number) => marge.haut + h - (v / yMax) * h;
    return { marge, h, g, colonne, barre, ecart, y };
  }, [largeur, mois, hauteur]);

  const actif = survol;
  // Sans aucun mouvement, un axe gradué de 0 à 1 DT ne dit rien et se lit
  // comme une panne. On le dit en une ligne.
  const vide = mois.every((m) => m.entrees === 0 && m.sorties === 0);

  if (vide) {
    return (
      <div
        className="flex w-full items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground"
        style={{ height: hauteur }}
      >
        Aucune opération sur la période
      </div>
    );
  }

  return (
    <div ref={ref} className="relative w-full" style={{ height: hauteur }}>
      {geo ? (
        <svg
          width={largeur}
          height={hauteur}
          role="img"
          aria-label="Entrées et sorties par mois"
          className="block"
          onMouseLeave={() => setSurvol(null)}
        >
          {geo.g.map((v) => (
            <g key={v}>
              <line
                x1={geo.marge.gauche}
                x2={largeur - geo.marge.droite}
                y1={geo.y(v)}
                y2={geo.y(v)}
                stroke="var(--border)"
                strokeOpacity={0.6}
              />
              <text
                x={geo.marge.gauche - 8}
                y={geo.y(v)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {court(v)}
              </text>
            </g>
          ))}

          {mois.map((m, i) => {
            const x0 = geo.marge.gauche + i * geo.colonne;
            const centre = x0 + geo.colonne / 2;
            const courant = m.mois === moisCourant;
            const estin = actif === i;
            const hE = geo.marge.haut + geo.h - geo.y(m.entrees);
            const hS = geo.marge.haut + geo.h - geo.y(m.sorties);
            return (
              <g key={m.mois} onMouseEnter={() => setSurvol(i)}>
                {/* Zone de survol pleine colonne : viser une barre de 6 px est pénible. */}
                <rect
                  x={x0}
                  y={geo.marge.haut}
                  width={geo.colonne}
                  height={geo.h}
                  fill={courant || estin ? "var(--muted)" : "transparent"}
                  fillOpacity={estin ? 0.9 : 0.6}
                  rx={6}
                />
                <rect
                  x={centre - geo.barre - geo.ecart / 2}
                  y={geo.y(m.entrees)}
                  width={geo.barre}
                  height={Math.max(0, hE)}
                  rx={2}
                  fill="var(--primary)"
                />
                <rect
                  x={centre + geo.ecart / 2}
                  y={geo.y(m.sorties)}
                  width={geo.barre}
                  height={Math.max(0, hS)}
                  rx={2}
                  fill="var(--muted-foreground)"
                  fillOpacity={0.45}
                />
                <text
                  x={centre}
                  y={hauteur - 6}
                  textAnchor="middle"
                  className={
                    courant
                      ? "fill-foreground text-[11px] font-medium"
                      : "fill-muted-foreground text-[11px]"
                  }
                >
                  {MOIS_COURT.format(new Date(`${m.mois}-01T00:00:00`)).replace(".", "")}
                </text>
              </g>
            );
          })}
        </svg>
      ) : null}

      {geo && actif != null ? (
        <div
          className="pointer-events-none absolute z-10 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs shadow-md"
          style={{
            left: Math.min(
              Math.max(geo.marge.gauche + actif * geo.colonne + geo.colonne / 2 - 80, 0),
              largeur - 160
            ),
            top: 0,
            width: 160,
          }}
        >
          <p className="mb-1 capitalize text-muted-foreground">
            {new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(
              new Date(`${mois[actif].mois}-01T00:00:00`)
            )}
          </p>
          <p className="flex justify-between gap-2 tabular-nums">
            <span className="text-muted-foreground">Entrées</span>
            {dt(mois[actif].entrees)}
          </p>
          <p className="flex justify-between gap-2 tabular-nums">
            <span className="text-muted-foreground">Sorties</span>
            {dt(mois[actif].sorties)}
          </p>
          <p className="mt-1 flex justify-between gap-2 border-t border-border pt-1 font-medium tabular-nums">
            <span className="text-muted-foreground">Net</span>
            {dtSigne(mois[actif].entrees - mois[actif].sorties)}
          </p>
        </div>
      ) : null}
    </div>
  );
}
