import { describe, expect, it } from "vitest";
import { SEUIL_PERTINENCE, fichesApplicables, lireFlux, pertinence, resumeExtractif } from "./veille";

const FLUX = `<?xml version="1.0"?><rss><channel>
<item><title>Fiscalité : les personnes physiques appelées à déposer leur troisième acompte</title>
<link>https://lapresse.tn/2026/12/23/fiscalite-acompte/</link><pubDate>Wed, 23 Dec 2026 11:22:21 +0000</pubDate>
<description><![CDATA[<p>La DGI rappelle le délai de dépôt&#8230;</p>]]></description></item>
<item><title>Facture électronique : une note commune précise l&#039;application aux associations</title>
<link>https://lapresse.tn/2026/12/20/facture/</link><pubDate>Sun, 20 Dec 2026 09:00:00 +0000</pubDate>
<description>La loi de finances étend la facturation électronique.</description></item>
<item><title>Lien piégé</title><link>javascript:alert(1)</link></item>
<item><title>Égypte : découverte de trois sarcophages</title><link>https://lapresse.tn/2026/12/23/egypte/</link></item>
</channel></rss>`;

describe("lireFlux", () => {
  it("lit titres, liens et dates, décode les entités, écarte les liens non web", () => {
    const a = lireFlux(FLUX);
    expect(a).toHaveLength(3);
    expect(a[1].titre).toBe("Facture électronique : une note commune précise l'application aux associations");
    expect(a[0].publieLe).toBe("2026-12-23T11:22:21.000Z");
    expect(a[0].description).toBe("La DGI rappelle le délai de dépôt…");
    expect(a.some((x) => x.url.startsWith("javascript"))).toBe(false);
  });
});

describe("pertinence", () => {
  it("garde les sujets fiscaux des associations, écarte le reste", () => {
    const [fiscal, facture, egypte] = lireFlux(FLUX);
    expect(pertinence(`${facture.titre} ${facture.description}`).score).toBeGreaterThanOrEqual(SEUIL_PERTINENCE);
    expect(pertinence(`${fiscal.titre} ${fiscal.description}`).mots).toContain("fiscalité");
    expect(pertinence(egypte.titre).score).toBeLessThan(SEUIL_PERTINENCE);
  });
});

describe("resumeExtractif", () => {
  it("reprend les phrases les plus parlantes, dans l'ordre, sans rien inventer", () => {
    const texte =
      "Le ministère a publié hier un communiqué de presse sur divers sujets administratifs. " +
      "Les associations assujetties à la TVA doivent adhérer à la facture électronique avant la fin du mois. " +
      "La météo de la semaine prochaine sera clémente sur le littoral selon les prévisions. " +
      "La note commune précise les sanctions prévues par la loi de finances pour les retardataires.";
    const r = resumeExtractif(texte, 2);
    expect(r).toBe(
      "Les associations assujetties à la TVA doivent adhérer à la facture électronique avant la fin du mois. La note commune précise les sanctions prévues par la loi de finances pour les retardataires."
    );
  });
});

describe("fichesApplicables", () => {
  it("retient la facture électronique pour un assujetti, pas pour un non-assujetti", () => {
    const base = { recoitDesDons: false, ressourcesAnnuelles: 20_000 };
    expect(fichesApplicables({ ...base, codeTVA: "A" }).some((f) => f.id === "facture-electronique-2026")).toBe(true);
    expect(fichesApplicables({ ...base, codeTVA: "N" }).some((f) => f.id === "facture-electronique-2026")).toBe(false);
  });

  it("signale le commissaire aux comptes au-delà de 100 000 DT, obligations en tête", () => {
    const f = fichesApplicables({ codeTVA: "N", recoitDesDons: true, ressourcesAnnuelles: 150_000 });
    expect(f.some((x) => x.id === "commissaire-aux-comptes")).toBe(true);
    expect(f.at(-1)?.importance).toBe("a-savoir");
  });
});
