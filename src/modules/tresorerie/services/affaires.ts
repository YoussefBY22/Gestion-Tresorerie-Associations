import type { Types } from "mongoose";
import { ClientModel, ProjetModel, type TypeProjet } from "@/modules/base/models";
import { FicheClientModel } from "@/modules/tresorerie/models";

/**
 * Client et affaire retrouvés ou créés — partagé par « Nouvelle affaire » et
 * par la facture saisie directement avec son motif (sponsoring, location…).
 *
 * Aucune vérification de droits ici : ce sont les actions appelantes qui les
 * font. Ce fichier ne fait que la tenue du registre.
 */

export type Coordonnees = {
  contact?: string;
  email?: string;
  telephone?: string;
  adresse?: string;
  matriculeFiscal?: string;
};

type IdMandat = Types.ObjectId | string;

function sansVides(c: Coordonnees): Coordonnees {
  return Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined && v !== "")) as Coordonnees;
}

/**
 * Un client existant (par son identifiant), ou retrouvé par son nom exact à
 * la casse près, ou créé. Deux fiches homonymes éparpilleraient ses factures
 * et ses créances : on ne crée jamais un doublon.
 */
export async function trouverOuCreerClient(
  mandat: IdMandat,
  d: { clientId?: string; organisation?: string } & Coordonnees
): Promise<{ ok: true; id: string; nom: string; cree: boolean } | { ok: false; message: string }> {
  const coordonnees = sansVides({
    contact: d.contact,
    email: d.email,
    telephone: d.telephone,
    adresse: d.adresse,
    matriculeFiscal: d.matriculeFiscal,
  });

  if (d.clientId) {
    const existant = await ClientModel.findOne({ _id: d.clientId, mandat }).select("_id organisation").lean();
    if (!existant) return { ok: false, message: "Ce client n'existe pas sur l'exercice en cours." };
    // Les coordonnées saisies complètent la fiche sans rien écraser de vide.
    if (Object.keys(coordonnees).length) await ClientModel.updateOne({ _id: existant._id }, { $set: coordonnees });
    return { ok: true, id: String(existant._id), nom: existant.organisation, cree: false };
  }

  const organisation = d.organisation?.trim();
  if (!organisation) {
    return { ok: false, message: "Indiquez le client : choisissez-en un dans la liste, ou saisissez le nom d'un nouveau." };
  }
  const deja = await ClientModel.findOne({
    mandat,
    organisation: { $regex: `^${organisation.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
  })
    .select("_id organisation")
    .lean();
  if (deja) {
    if (Object.keys(coordonnees).length) await ClientModel.updateOne({ _id: deja._id }, { $set: coordonnees });
    return { ok: true, id: String(deja._id), nom: deja.organisation, cree: false };
  }
  const cree = await ClientModel.create({ mandat, organisation, ...coordonnees });
  return { ok: true, id: String(cree._id), nom: cree.organisation, cree: true };
}

/**
 * La fiche de facturation de l'affaire (adresse, matricule fiscal) : c'est
 * elle que l'émission d'une facture va chercher. Ouverte tout de suite, pour
 * ne pas émettre une première facture avec ces champs vides.
 */
export async function ouvrirFicheClient(mandat: IdMandat, projet: Types.ObjectId | string, c: Coordonnees) {
  await FicheClientModel.findOneAndUpdate(
    { projet },
    { $setOnInsert: { mandat, projet, ...sansVides(c) } },
    { upsert: true }
  );
}

/**
 * L'affaire d'une facture saisie avec son motif : retrouvée si le client a
 * déjà une affaire de ce nom sur l'exercice, sinon créée avec le motif pour
 * type et le montant facturé pour montant convenu.
 */
export async function affairePourFacture(
  mandat: IdMandat,
  d: { client: string; objet: string; motif: TypeProjet; montantHT: number; coordonnees: Coordonnees }
): Promise<{ id: Types.ObjectId; nom: string; cree: boolean }> {
  const existante = await ProjetModel.findOne({ mandat, client: d.client, nom: d.objet }).select("_id nom").lean();
  if (existante) {
    await ouvrirFicheClient(mandat, existante._id, d.coordonnees);
    return { id: existante._id, nom: existante.nom, cree: false };
  }
  const projet = await ProjetModel.create({
    mandat,
    nom: d.objet,
    client: d.client,
    type: d.motif,
    statut: "EN_COURS",
    caSigne: d.montantHT,
  });
  await ouvrirFicheClient(mandat, projet._id, d.coordonnees);
  return { id: projet._id, nom: projet.nom, cree: true };
}
