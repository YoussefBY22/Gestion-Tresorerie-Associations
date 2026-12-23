import { describe, expect, it } from "vitest";
import { config } from "./proxy";

/**
 * Le matcher du proxy décide de ce qui est protégé. Une virgule mal placée y
 * a deux conséquences opposées et toutes deux graves : exposer l'application entier,
 * ou bloquer une page publique derrière un écran de connexion. Il mérite donc
 * ses propres tests.
 */

const motif = config.matcher[0];
// Next compile le matcher comme un chemin complet : on ancre pour reproduire.
const regex = new RegExp(`^${motif}$`);

const protege = (chemin: string) => regex.test(chemin);

describe("matcher du proxy", () => {
  it("protège les pages de l'application", () => {
    for (const chemin of [
      "/",
      "/documents",
      "/documents/abc123",
      "/tresorerie/recus",
      "/admin/utilisateurs",
      "/formulaires",
      "/formulaires/abc123",
    ]) {
      expect(protege(chemin), `${chemin} devrait être protégé`).toBe(true);
    }
  });

  it("protège les routes d'API métier", () => {
    expect(protege("/api/documents/abc/fichier")).toBe(true);
  });

  it("laisse passer le flux de connexion et les sondes", () => {
    for (const chemin of [
      "/login",
      "/mot-de-passe-oublie",
      "/manifest.webmanifest",
      "/icones/icone-192.png",
      "/api/auth/session",
      "/api/health",
    ]) {
      expect(protege(chemin), `${chemin} devrait être public`).toBe(false);
    }
  });

  it("protège les anciens chemins publics de l'ERP", () => {
    // Formulaires publics, tâches planifiées et webhooks n'existent pas dans
    // la Trésorerie : les laisser ouverts n'offrait qu'une surface d'attaque.
    for (const chemin of ["/f/abc", "/api/cron/rappels", "/api/webhooks/wordpress"]) {
      expect(protege(chemin), `${chemin} devrait être protégé`).toBe(true);
    }
  });

  it("ne rend pas public tout ce qui commence par « f »", () => {
    // L'exclusion porte sur le segment « f/ », pas sur la lettre : une
    // exclusion trop large ouvrirait /factures ou /formulaires.
    expect(protege("/formulaires")).toBe(true);
    expect(protege("/factures")).toBe(true);
    expect(protege("/f")).toBe(true);
  });

  it("laisse passer les assets", () => {
    expect(protege("/_next/static/chunk.js")).toBe(false);
    expect(protege("/favicon.ico")).toBe(false);
    expect(protege("/logo.png")).toBe(false);
  });
});
