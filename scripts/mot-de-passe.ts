/**
 * Redéfinit le mot de passe d'un compte depuis le poste qui héberge
 * l'application — le recours quand plus personne ne peut se connecter
 * (ni administrateur disponible, ni code de secours).
 *
 * Usage : npm run mot-de-passe -- adresse@exemple.org
 *
 * Un mot de passe provisoire aléatoire est tiré, affiché une fois, et
 * seule son empreinte est enregistrée. La personne le change ensuite
 * depuis Mon compte. Avoir accès à ce poste et à sa base, c'est déjà avoir
 * accès aux données : le script n'ouvre aucune porte supplémentaire.
 */
import { randomInt } from "node:crypto";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { UtilisateurModel } from "../src/modules/core/models";

const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

async function main() {
  const uri = process.env.MONGODB_URI;
  const email = (process.argv[2] ?? "").toLowerCase().trim();
  if (!uri) {
    console.error("❌ MONGODB_URI absent de .env.local");
    process.exit(1);
  }
  if (!email.includes("@")) {
    console.error("Usage : npm run mot-de-passe -- adresse@exemple.org");
    process.exit(1);
  }

  await mongoose.connect(uri);
  const utilisateur = await UtilisateurModel.findOne({ email });
  if (!utilisateur) {
    console.error(`❌ Aucun compte pour ${email}.`);
    await mongoose.disconnect();
    process.exit(1);
  }

  let provisoire = "";
  for (let i = 0; i < 16; i++) provisoire += ALPHABET[randomInt(ALPHABET.length)];
  utilisateur.motDePasseHash = await bcrypt.hash(provisoire, 12);
  utilisateur.motDePasseModifieLe = new Date();
  await utilisateur.save();
  await mongoose.disconnect();

  console.log(`✅ Mot de passe provisoire de ${email} :\n\n   ${provisoire}\n`);
  console.log("   Il ne sera plus affiché. À changer dès la connexion, depuis Mon compte.");
}

main().catch(async (err) => {
  console.error("❌", err instanceof Error ? err.message : err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
