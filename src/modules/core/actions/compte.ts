"use server";

import { headers } from "next/headers";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "@/auth";
import { connectDb } from "@/lib/db";
import { oublier, tenter } from "@/lib/limiteur";
import { UtilisateurModel } from "@/modules/core/models";
import { journaliser } from "@/modules/core/services/journal";
import { genererCodes, normaliserCode } from "@/modules/core/services/codes-secours";

/**
 * Compte de l'utilisateur connecté, et récupération d'accès sans e-mail.
 *
 * L'application n'appelle aucun service extérieur : pas d'e-mail de
 * réinitialisation. À la place, des **codes de secours** à usage unique,
 * générés par la personne elle-même et gardés hors de l'application
 * (papier, gestionnaire de mots de passe). Un administrateur peut aussi
 * redéfinir un mot de passe, et le script `npm run mot-de-passe` le fait
 * depuis le poste qui héberge l'application.
 */

export type Retour = { ok: boolean; message: string; codes?: string[] } | null;

/** Empreinte de comparaison quand le compte n'existe pas (temps constant). */
const HASH_FACTICE = bcrypt.hashSync("compte-inexistant", 10);

const MOT_DE_PASSE = z
  .string()
  .min(12, "Au moins 12 caractères.")
  .max(200, "200 caractères au plus.");

async function exigerSession() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Session expirée : reconnectez-vous.");
  return session;
}

export async function changerMotDePasse(_avant: Retour, formData: FormData): Promise<Retour> {
  const session = await exigerSession();
  const actuel = String(formData.get("actuel") ?? "");
  const nouveau = MOT_DE_PASSE.safeParse(String(formData.get("nouveau") ?? ""));
  if (!nouveau.success) return { ok: false, message: nouveau.error.issues[0].message };
  if (nouveau.data !== String(formData.get("confirmation") ?? "")) {
    return { ok: false, message: "Les deux saisies du nouveau mot de passe diffèrent." };
  }

  const verrou = tenter(`changer:${session.user.id}`, 5, 15 * 60_000);
  if (!verrou.permis) return { ok: false, message: "Trop d'essais. Réessayez dans quelques minutes." };

  await connectDb();
  const utilisateur = await UtilisateurModel.findById(session.user.id).select("+motDePasseHash");
  if (!utilisateur?.motDePasseHash || !(await bcrypt.compare(actuel, utilisateur.motDePasseHash))) {
    return { ok: false, message: "Mot de passe actuel incorrect." };
  }
  if (await bcrypt.compare(nouveau.data, utilisateur.motDePasseHash)) {
    return { ok: false, message: "Le nouveau mot de passe doit différer de l'actuel." };
  }

  utilisateur.motDePasseHash = await bcrypt.hash(nouveau.data, 12);
  utilisateur.motDePasseModifieLe = new Date();
  await utilisateur.save();
  oublier(`changer:${session.user.id}`);
  await journaliser(session, {
    action: "compte.motDePasse.modifier",
    entite: "Utilisateur",
    entiteId: session.user.id,
  });
  return { ok: true, message: "Mot de passe modifié." };
}

/**
 * Génère dix nouveaux codes de secours (les anciens cessent de valoir). Le
 * mot de passe actuel est redemandé : une session laissée ouverte ne doit
 * pas suffire à se fabriquer un accès de secours.
 */
export async function genererCodesSecours(_avant: Retour, formData: FormData): Promise<Retour> {
  const session = await exigerSession();
  const actuel = String(formData.get("actuel") ?? "");

  const verrou = tenter(`codes:${session.user.id}`, 5, 15 * 60_000);
  if (!verrou.permis) return { ok: false, message: "Trop d'essais. Réessayez dans quelques minutes." };

  await connectDb();
  const utilisateur = await UtilisateurModel.findById(session.user.id).select("+motDePasseHash +codesSecours");
  if (!utilisateur?.motDePasseHash || !(await bcrypt.compare(actuel, utilisateur.motDePasseHash))) {
    return { ok: false, message: "Mot de passe actuel incorrect." };
  }

  const codes = genererCodes(10);
  const empreintes = await Promise.all(codes.map((c) => bcrypt.hash(normaliserCode(c), 10)));
  utilisateur.set("codesSecours", empreintes.map((hash) => ({ hash })));
  utilisateur.codesSecoursGeneresLe = new Date();
  await utilisateur.save();
  oublier(`codes:${session.user.id}`);
  await journaliser(session, {
    action: "compte.codesSecours.generer",
    entite: "Utilisateur",
    entiteId: session.user.id,
  });
  return { ok: true, message: "Codes générés : notez-les maintenant, ils ne seront plus affichés.", codes };
}

/**
 * Réinitialisation par code de secours — **action publique** (pas de
 * session, par définition). Protégée par : limitation des essais par adresse
 * et par IP, réponse identique que le compte existe ou non, code consommé
 * après usage.
 */
export async function reinitialiserParCode(_avant: Retour, formData: FormData): Promise<Retour> {
  const email = String(formData.get("email") ?? "").toLowerCase().trim();
  const code = normaliserCode(String(formData.get("code") ?? ""));
  const nouveau = MOT_DE_PASSE.safeParse(String(formData.get("nouveau") ?? ""));
  if (!nouveau.success) return { ok: false, message: nouveau.error.issues[0].message };
  if (nouveau.data !== String(formData.get("confirmation") ?? "")) {
    return { ok: false, message: "Les deux saisies du nouveau mot de passe diffèrent." };
  }

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const parAdresse = tenter(`secours:${email}`, 5, 30 * 60_000);
  const parIp = tenter(`secours-ip:${ip}`, 20, 30 * 60_000);
  if (!parAdresse.permis || !parIp.permis) {
    return { ok: false, message: "Trop d'essais. Réessayez dans une demi-heure." };
  }

  const refus: Retour = { ok: false, message: "Adresse ou code de secours invalide." };
  if (!email || code.length !== 8) return refus;

  await connectDb();
  const utilisateur = await UtilisateurModel.findOne({ email }).select("+motDePasseHash +codesSecours");
  if (!utilisateur || !utilisateur.actif) {
    // Même coût qu'une vérification réelle : la durée ne trahit pas l'adresse.
    await bcrypt.compare(code, HASH_FACTICE);
    return refus;
  }

  const codes = (utilisateur.codesSecours ?? []) as { hash: string; utiliseLe?: Date | null }[];
  let trouve = -1;
  for (let i = 0; i < codes.length; i++) {
    if (!codes[i].utiliseLe && (await bcrypt.compare(code, codes[i].hash))) {
      trouve = i;
      break;
    }
  }
  if (trouve < 0) return refus;

  codes[trouve].utiliseLe = new Date();
  utilisateur.set("codesSecours", codes);
  utilisateur.motDePasseHash = await bcrypt.hash(nouveau.data, 12);
  utilisateur.motDePasseModifieLe = new Date();
  await utilisateur.save();
  oublier(`secours:${email}`);

  const restants = codes.filter((c) => !c.utiliseLe).length;
  await journaliser(null, {
    action: "compte.motDePasse.reinitialiserParCode",
    entite: "Utilisateur",
    entiteId: String(utilisateur._id),
    details: `${email} · ${restants} code(s) restant(s)`,
  });
  return {
    ok: true,
    message:
      restants > 0
        ? `Mot de passe redéfini. Il vous reste ${restants} code(s) de secours.`
        : "Mot de passe redéfini. C'était votre dernier code : générez-en de nouveaux depuis Mon compte.",
  };
}
