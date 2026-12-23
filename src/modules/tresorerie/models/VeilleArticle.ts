import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/** Article détecté par la veille juridique (flux RSS de la presse). */
const VeilleArticleSchema = new Schema(
  {
    url: { type: String, required: true, unique: true },
    titre: { type: String, required: true, trim: true },
    source: { type: String, required: true, trim: true },
    publieLe: { type: Date },
    resume: { type: String, trim: true },
    motsCles: { type: [String], default: [] },
    score: { type: Number, default: 0 },
    lu: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: "veilleArticles" }
);

export type VeilleArticle = InferSchemaType<typeof VeilleArticleSchema> & { _id: mongoose.Types.ObjectId };
export const VeilleArticleModel: Model<VeilleArticle> =
  (mongoose.models.VeilleArticle as Model<VeilleArticle>) ??
  mongoose.model<VeilleArticle>("VeilleArticle", VeilleArticleSchema);
