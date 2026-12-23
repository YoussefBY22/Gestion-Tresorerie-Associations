"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { connectDb } from "@/lib/db";
import { exigerModuleEtPermission } from "@/lib/autorisation";
import { journaliser } from "@/modules/core/services/journal";
import { notifier } from "@/modules/core/services/notifications";
import { VeilleArticleModel } from "@/modules/tresorerie/models";
import { SEUIL_PERTINENCE, lireFlux, pertinence, resumeExtractif } from "@/modules/tresorerie/services/veille";

/**
 * Flux surveillés : liste fixe, jamais une adresse saisie (pas de requête
 * vers une adresse arbitraire depuis le serveur). Presse économique
 * tunisienne, flux publiés pour les lecteurs RSS.
 */
const FLUX = [
  { source: "La Presse", url: "https://lapresse.tn/feed/" },
  { source: "La Presse — Économie", url: "https://lapresse.tn/category/economie/feed/" },
];

const INTERVALLE_MS = 6 * 3600 * 1000;
let derniereVerification = 0;

async function telecharger(url: string): Promise<string> {
  const reponse = await fetch(url, {
    headers: { "User-Agent": "Tresorerie-associations (lecteur RSS)", Accept: "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(10_000),
    redirect: "follow",
  });
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
  const texte = await reponse.text();
  return texte.slice(0, 3_000_000);
}

/**
 * Relit les flux (au plus toutes les 6 heures, sauf demande expresse) et
 * garde les articles pertinents pour une association. Renvoie le nombre
 * de nouveautés.
 */
export async function actualiserVeille(force = false): Promise<{ nouveaux: number; erreurs: string[] }> {
  const session = await exigerModuleEtPermission("tresorerie", "lire");
  // Même « forcée », une relecture par minute au plus : pas de rafale de
  // requêtes vers les flux depuis le serveur.
  if (Date.now() - derniereVerification < (force ? 60_000 : INTERVALLE_MS)) return { nouveaux: 0, erreurs: [] };
  derniereVerification = Date.now();
  await connectDb();
  let nouveaux = 0;
  const erreurs: string[] = [];
  for (const flux of FLUX) {
    try {
      for (const a of lireFlux(await telecharger(flux.url))) {
        const p = pertinence(`${a.titre} ${a.description}`);
        if (p.score < SEUIL_PERTINENCE) continue;
        const r = await VeilleArticleModel.updateOne(
          { url: a.url },
          {
            $setOnInsert: {
              url: a.url,
              titre: a.titre.slice(0, 300),
              source: flux.source,
              publieLe: a.publieLe ? new Date(a.publieLe) : undefined,
              resume: resumeExtractif(a.description, 2).slice(0, 800),
              motsCles: p.mots,
              score: p.score,
              lu: false,
            },
          },
          { upsert: true }
        );
        nouveaux += r.upsertedCount;
      }
    } catch (err) {
      erreurs.push(`${flux.source} : ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (nouveaux > 0) {
    await journaliser(session, { action: "veille.actualiser", entite: "VeilleArticle", details: `${nouveaux} nouveauté(s)` });
    // La cloche prévient le trésorier et l'administrateur ; une seule
    // notification par jour (clé d'idempotence).
    await notifier(
      { roles: ["TRESORIER", "ADMIN"] },
      {
        titre: `${nouveaux} nouveauté${nouveaux > 1 ? "s" : ""} juridique${nouveaux > 1 ? "s" : ""}`,
        message: "Des articles sur la fiscalité ou les associations ont été repérés : à lire dans la veille juridique.",
        lien: "/tresorerie/veille",
        type: "info",
        cle: `veille-${new Date().toISOString().slice(0, 10)}`,
      }
    ).catch(() => 0);
  }
  revalidatePath("/tresorerie/veille");
  return { nouveaux, erreurs };
}

export async function marquerVeilleLue(formData: FormData) {
  const session = await exigerModuleEtPermission("tresorerie", "lire");
  const id = z.string().regex(/^[a-f0-9]{24}$|^tout$/).parse(formData.get("id"));
  await connectDb();
  if (id === "tout") await VeilleArticleModel.updateMany({ lu: false }, { $set: { lu: true } });
  else await VeilleArticleModel.updateOne({ _id: id }, { $set: { lu: true } });
  await journaliser(session, { action: "veille.lu", entite: "VeilleArticle", details: id === "tout" ? "tout" : id });
  revalidatePath("/tresorerie/veille");
}
