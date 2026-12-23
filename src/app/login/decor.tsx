/**
 * Décor de l'écran de connexion — cinq fonds au choix (Paramétrage ›
 * Apparence › Fond de l'écran de connexion).
 *
 * Purement ornementaux (`aria-hidden`), en SVG et dégradés CSS : aucune
 * image chargée. Les animations ne bougent que `transform` et `opacity`
 * (traitées par la carte graphique) et jamais de flou animé, coûteux sur un
 * ordinateur modeste. Elles se coupent si le système demande moins de
 * mouvement (voir `globals.css`). Les couleurs suivent la charte de la
 * structure (`--primary`, `--sidebar`), en clair comme en sombre.
 */

export const FONDS_CONNEXION = [
  { valeur: "aurore", libelle: "Aurore (dégradés qui dérivent)" },
  { valeur: "vagues", libelle: "Vagues" },
  { valeur: "courbe", libelle: "Courbe de trésorerie" },
  { valeur: "points", libelle: "Trame de points" },
  { valeur: "uni", libelle: "Uni, sans animation" },
] as const;

export type FondConnexion = (typeof FONDS_CONNEXION)[number]["valeur"];

export function DecorConnexion({ fond = "aurore" }: { fond?: string }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {fond === "vagues" ? (
        <Vagues />
      ) : fond === "courbe" ? (
        <Courbe />
      ) : fond === "points" ? (
        <Points />
      ) : fond === "uni" ? (
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(160deg, color-mix(in oklab, var(--primary) 10%, var(--background)) 0%, var(--background) 60%)",
          }}
        />
      ) : (
        <Aurore />
      )}
    </div>
  );
}

/** Trois nappes de couleur très diluées qui dérivent lentement. */
function Aurore() {
  const nappe = (couleur: string, dosage: number) =>
    `radial-gradient(closest-side, color-mix(in oklab, ${couleur} ${dosage}%, transparent), transparent)`;
  return (
    <>
      <div className="absolute inset-0 bg-background" />
      <div
        className="fond-derive absolute -left-[20%] -top-[30%] h-[80vmax] w-[80vmax]"
        style={{ background: nappe("var(--primary)", 48) }}
      />
      <div
        className="fond-derive absolute -bottom-[35%] -right-[25%] h-[85vmax] w-[85vmax]"
        style={{ background: nappe("var(--accent-teal)", 40), animationDelay: "-9s", animationDuration: "26s" }}
      />
      <div
        className="fond-derive absolute left-[30%] top-[40%] h-[50vmax] w-[50vmax]"
        style={{ background: nappe("var(--primary)", 28), animationDelay: "-4s", animationDuration: "32s" }}
      />
    </>
  );
}

/** Deux vagues superposées qui glissent en bas de l'écran. */
function Vagues() {
  const chemin =
    "M0 60 C 150 100 350 0 600 50 C 850 100 1050 10 1200 60 L1200 160 L0 160 Z";
  return (
    <>
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, var(--background) 0%, color-mix(in oklab, var(--primary) 8%, var(--background)) 100%)",
        }}
      />
      {[
        { opacite: 0.22, duree: "18s", bas: 0 },
        { opacite: 0.14, duree: "26s", bas: 24 },
      ].map((v, i) => (
        <div key={i} className="absolute inset-x-0 h-40 overflow-hidden" style={{ bottom: v.bas }}>
          <svg
            className="fond-vague absolute bottom-0 left-0 h-full w-[200%]"
            viewBox="0 0 2400 160"
            preserveAspectRatio="none"
            style={{ animationDuration: v.duree, animationDirection: i ? "reverse" : "normal" }}
          >
            <path d={chemin} fill="var(--primary)" opacity={v.opacite} />
            <path d={chemin} transform="translate(1200 0)" fill="var(--primary)" opacity={v.opacite} />
          </svg>
        </div>
      ))}
    </>
  );
}

/** Une courbe de trésorerie qui se trace et monte, sur une trame légère. */
function Courbe() {
  return (
    <>
      <div className="absolute inset-0 bg-background" />
      <svg className="absolute inset-0 h-full w-full opacity-60">
        <defs>
          <pattern id="trame-connexion" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M48 0H0V48" fill="none" stroke="var(--border)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#trame-connexion)" />
      </svg>
      <svg
        className="absolute bottom-0 left-0 h-1/2 w-full"
        viewBox="0 0 1200 400"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="aire-connexion" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 330 C 160 320 240 260 380 280 S 620 200 760 190 S 1000 90 1200 70 L1200 400 L0 400 Z"
          fill="url(#aire-connexion)"
        />
        <path
          className="anim-trace"
          style={{ ["--longueur" as string]: 1600 }}
          d="M0 330 C 160 320 240 260 380 280 S 620 200 760 190 S 1000 90 1200 70"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2.5"
          opacity="0.55"
        />
      </svg>
    </>
  );
}

/** Une trame de points qui ondule doucement. */
function Points() {
  return (
    <>
      <div className="absolute inset-0 bg-background" />
      <div
        className="fond-derive absolute -inset-[10%]"
        style={{
          backgroundImage:
            "radial-gradient(color-mix(in oklab, var(--primary) 35%, transparent) 1.2px, transparent 1.4px)",
          backgroundSize: "22px 22px",
          animationDuration: "40s",
          maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
        }}
      />
    </>
  );
}
