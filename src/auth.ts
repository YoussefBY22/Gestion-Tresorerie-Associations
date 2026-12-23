import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { CredentialsSignin } from "next-auth";
import { oublier, tenter } from "@/lib/limiteur";

/** Refus après trop d'essais : la page de connexion affiche un message dédié. */
class TropDEssais extends CredentialsSignin {
  code = "trop_essais";
}
import { connectDb } from "@/lib/db";
import { UtilisateurModel } from "@/modules/base/models";

/**
 * Authentification — comptes locaux, et rien d'autre.
 *
 * L'ERP dont cette application est issue s'authentifiait par le Workspace
 * Google de la structure. Ce choix ne tient plus ici : une association ou un
 * club n'a pas forcément de domaine, et faire dépendre l'accès aux comptes
 * d'un fournisseur externe est un risque inutile pour un outil qui doit
 * rester disponible le soir d'une assemblée générale.
 *
 * Donc : e-mail et mot de passe, hachés en base (bcrypt), gérés depuis
 * l'application par un administrateur.
 *
 * Deux règles tenues ici :
 *
 * 1. **Le refus ne distingue jamais** « compte inconnu » de « mot de passe
 *    faux ». Les distinguer dirait à un inconnu quelles adresses existent.
 * 2. **Un compte désactivé est refusé sans être supprimé** : le journal doit
 *    continuer de nommer qui a écrit quoi, même après un départ.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  providers: [
    Credentials({
      id: "credentials",
      name: "Compte",
      credentials: { email: {}, motDePasse: {} },
      async authorize(credentials, requete) {
        const email = String(credentials?.email ?? "")
          .toLowerCase()
          .trim();
        const motDePasse = String(credentials?.motDePasse ?? "");
        if (!email || !motDePasse) return null;

        // Contre la force brute : 8 essais par adresse et 30 par IP, sur
        // 15 minutes. Au-delà, refus distinct (« trop d'essais »), sans dire
        // si l'adresse existe.
        const ip =
          requete?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
        const parAdresse = tenter(`connexion:${email}`, 8, 15 * 60_000);
        const parIp = tenter(`connexion-ip:${ip}`, 30, 15 * 60_000);
        if (!parAdresse.permis || !parIp.permis) throw new TropDEssais();

        try {
          await connectDb();
          const utilisateur = await UtilisateurModel.findOne({ email }).select(
            "+motDePasseHash"
          );
          if (!utilisateur?.motDePasseHash || !utilisateur.actif) {
            console.warn("[auth] Refus — compte inconnu ou désactivé :", email);
            return null;
          }

          const correspond = await bcrypt.compare(
            motDePasse,
            utilisateur.motDePasseHash
          );
          if (!correspond) {
            console.warn("[auth] Refus — mot de passe erroné :", email);
            return null;
          }

          utilisateur.dernierAcces = new Date();
          await utilisateur.save();
          oublier(`connexion:${email}`);

          return {
            id: String(utilisateur._id),
            email: utilisateur.email,
            name: utilisateur.nom,
            /*
             * Recopie en primitives : `utilisateur.roles` est un tableau
             * Mongoose, et Auth.js sérialise le jeton par `structuredClone`,
             * qui lève DataCloneError sur ce type. Sans cette copie, AUCUNE
             * connexion n'aboutit — le symptôme est un CallbackRouteError
             * opaque, qui coûte des heures à diagnostiquer.
             */
            roles: Array.from(utilisateur.roles ?? [], String),
          };
        } catch (err) {
          // Une base injoignable ne doit pas ressembler à un mauvais mot de
          // passe : on le distingue dans les journaux du serveur.
          console.error("[auth] Base injoignable :", err);
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.utilisateurId = (user as { id: string }).id;
        token.roles = (user as { roles?: string[] }).roles ?? [];
        token.verifieLe = Date.now();
        return token;
      }
      /*
       * Les rôles étaient figés dans le jeton pour 12 heures : un compte
       * désactivé ou rétrogradé gardait ses droits jusqu'à l'expiration.
       * Le compte est relu au plus une fois par minute ; désactivé, supprimé
       * ou dont le mot de passe a changé depuis l'ouverture de la session,
       * la session est close.
       */
      const derniere = Number(token.verifieLe ?? 0);
      if (token.utilisateurId && Date.now() - derniere > 60_000) {
        try {
          await connectDb();
          const u = await UtilisateurModel.findById(token.utilisateurId)
            .select("actif roles motDePasseModifieLe")
            .lean();
          const emisLe = Number(token.iat ?? 0) * 1000;
          if (
            !u ||
            u.actif === false ||
            (u.motDePasseModifieLe && new Date(u.motDePasseModifieLe).getTime() > emisLe + 5_000)
          ) {
            return null;
          }
          token.roles = Array.from(u.roles ?? [], String);
          token.verifieLe = Date.now();
        } catch {
          // Base momentanément injoignable : on garde la session telle quelle.
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.utilisateurId as string) ?? "";
        session.user.roles = (token.roles as string[]) ?? [];
      }
      return session;
    },
  },
});
