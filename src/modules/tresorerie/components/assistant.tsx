"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mic, MicOff, MessageSquareText, Send } from "lucide-react";
import { Panneau } from "@/components/ui/panneau";
import { repondreAssistant, type ReponseAssistant } from "@/modules/tresorerie/actions/assistant";
import { creerFacture, encaisserFacture, saisirFlux } from "@/modules/tresorerie/actions/tresorerie";
import { ajouterAgios, genererRapportMensuel } from "@/modules/tresorerie/actions/fiscal";
import { dt } from "@/lib/montants";

type Message = { de: "moi" | "assistant"; texte: string; reponse?: ReponseAssistant; fait?: string };

const SUGGESTIONS = ["Quel est notre solde ?", "Factures impayées", "Revenus du mois dernier", "Comment faire la déclaration ?"];

// Reconnaissance vocale du navigateur (Chrome, Edge, Safari).
type Reconnaissance = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};
function creerReconnaissance(): Reconnaissance | null {
  const w = window as unknown as { SpeechRecognition?: new () => Reconnaissance; webkitSpeechRecognition?: new () => Reconnaissance };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}

/**
 * Assistant : questions sur les données de l'association et petites
 * saisies, à l'écrit ou à la voix, en français ou en anglais. Aucune IA
 * générative : les réponses sont calculées (voir services/assistant.ts).
 */
export function Assistant() {
  const [ouvert, setOuvert] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [saisie, setSaisie] = useState("");
  const [enCours, demarrer] = useTransition();
  const [ecoute, setEcoute] = useState(false);
  const [langueVoix, setLangueVoix] = useState<"fr-FR" | "en-US">("fr-FR");
  const [voixPossible, setVoixPossible] = useState(false);
  const reco = useRef<Reconnaissance | null>(null);
  const router = useRouter();
  // Sujet de la dernière réponse : « et février ? » le reprend.
  const suite = useRef<ReponseAssistant["suite"] | null>(null);
  const fin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Détection côté navigateur uniquement (pas de différence au rendu serveur).
    const id = setTimeout(() => {
      setVoixPossible(creerReconnaissance() !== null);
      if (navigator.language?.startsWith("en")) setLangueVoix("en-US");
    }, 0);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    fin.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  function envoyer(question: string) {
    const q = question.trim();
    if (!q) return;
    setSaisie("");
    setMessages((m) => [...m, { de: "moi", texte: q }]);
    demarrer(async () => {
      try {
        const reponse = await repondreAssistant(q, suite.current ?? null);
        suite.current = reponse.suite ?? null;
        // « Ouvre le budget » : la page s'ouvre, la conversation reste là.
        if (reponse.aller) router.push(reponse.aller);
        setMessages((m) => [...m, { de: "assistant", texte: reponse.texte, reponse }]);
      } catch {
        setMessages((m) => [...m, { de: "assistant", texte: "Réponse impossible pour l'instant." }]);
      }
    });
  }

  function basculerVoix() {
    if (ecoute) {
      reco.current?.stop();
      return;
    }
    const r = creerReconnaissance();
    if (!r) return;
    r.lang = langueVoix;
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      const dernier = e.results[e.results.length - 1];
      const texte = dernier[0].transcript;
      setSaisie(texte);
      if (dernier.isFinal) envoyer(texte);
    };
    r.onend = () => setEcoute(false);
    r.onerror = () => setEcoute(false);
    reco.current = r;
    setEcoute(true);
    r.start();
  }

  function confirmer(index: number, confirmation: NonNullable<ReponseAssistant["confirmation"]>, mode?: string) {
    demarrer(async () => {
      let fait = "";
      try {
        const d = new FormData();
        if (confirmation.type === "facture") {
          d.set("projetId", confirmation.projetId);
          d.set("montantHT", String(confirmation.montantHT));
          d.set("tauxTVA", "19");
          d.set("echeance", confirmation.echeance);
          const r = await creerFacture(d);
          fait = r.message;
        } else if (confirmation.type === "depense" || confirmation.type === "recette") {
          d.set("type", confirmation.type === "depense" ? "DECAISSEMENT" : "ENCAISSEMENT");
          d.set("montant", String(confirmation.montant));
          d.set("date", new Date().toISOString().slice(0, 10));
          d.set("tiers", confirmation.tiers);
          d.set("categorie", confirmation.categorie);
          d.set("modePaiement", mode ?? "ESPECES");
          await saisirFlux(d);
          fait = confirmation.type === "depense" ? "Dépense enregistrée dans Opérations." : "Recette enregistrée dans Opérations.";
        } else if (confirmation.type === "encaissement") {
          d.set("date", new Date().toISOString().slice(0, 10));
          d.set("modePaiement", mode ?? "VIREMENT");
          await encaisserFacture(confirmation.factureId, d);
          fait = `${confirmation.numero} encaissée.`;
        } else if (confirmation.type === "agio") {
          d.set("mois", confirmation.mois);
          d.set("libelle", confirmation.libelle);
          d.set("montantHT", String(confirmation.montantHT));
          d.set("tauxTVA", "19");
          await ajouterAgios(d);
          fait = "Agios ajoutés à la déclaration.";
        } else {
          d.set("mois", confirmation.mois);
          d.set("moisFin", confirmation.moisFin);
          await genererRapportMensuel(d);
          fait = "Rapport généré : il est dans Documents.";
        }
      } catch (err) {
        fait = err instanceof Error ? err.message : String(err);
      }
      setMessages((m) => m.map((x, i) => (i === index ? { ...x, fait } : x)));
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="fixed bottom-4 right-4 z-40 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground shadow-lg transition-colors hover:bg-primary/90"
        aria-label="Ouvrir l'assistant"
      >
        <MessageSquareText size={18} aria-hidden />
        <span className="hidden sm:inline">Assistant</span>
      </button>

      <Panneau ouvert={ouvert} fermer={() => setOuvert(false)} titre="Assistant">
        <div className="flex h-full min-h-[60vh] flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto pb-3">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Posez une question sur vos comptes, ou demandez une saisie : « facture de 1 000 DT pour … », « dépense de 45 DT pour le transport ».
                </p>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => envoyer(s)} className="rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {messages.map((m, i) => (
              <div key={i} className={m.de === "moi" ? "flex justify-end" : ""}>
                <div className={`max-w-[90%] rounded-xl px-3 py-2 text-sm ${m.de === "moi" ? "bg-primary text-primary-foreground" : "border border-border bg-card"}`}>
                  <p>{m.texte}</p>
                  {m.reponse?.lignes?.length ? (
                    <dl className="mt-2 space-y-1 text-xs">
                      {m.reponse.lignes.map((l, j) => (
                        <div key={j} className="flex justify-between gap-3">
                          <dt className="min-w-0 truncate text-muted-foreground">{l.libelle}</dt>
                          <dd className="whitespace-nowrap tabular-nums">{l.valeur}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {m.reponse?.confirmation ? (
                    <CarteConfirmation
                      confirmation={m.reponse.confirmation}
                      fait={m.fait}
                      enCours={enCours}
                      confirmer={(mode) => confirmer(i, m.reponse!.confirmation!, mode)}
                    />
                  ) : null}
                  {m.reponse?.liens?.length ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {m.reponse.liens.map((l) => (
                        <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90">
                          {l.libelle}
                        </a>
                      ))}
                    </div>
                  ) : null}
                  {m.reponse?.lien ? (
                    <Link href={m.reponse.lien.href} onClick={() => setOuvert(false)} className="mt-2 inline-block text-xs text-primary hover:underline">
                      {m.reponse.lien.libelle} →
                    </Link>
                  ) : null}
                </div>
              </div>
            ))}
            {enCours ? <p className="text-xs text-muted-foreground">…</p> : null}
            <div ref={fin} />
          </div>

          <form
            className="flex items-center gap-2 border-t border-border pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              envoyer(saisie);
            }}
          >
            {voixPossible ? (
              <>
                <select
                  aria-label="Langue de la dictée"
                  value={langueVoix}
                  onChange={(e) => setLangueVoix(e.target.value as "fr-FR" | "en-US")}
                  className="h-9 rounded-md border border-border bg-card px-1.5 text-xs"
                >
                  <option value="fr-FR">FR</option>
                  <option value="en-US">EN</option>
                </select>
                <button
                  type="button"
                  onClick={basculerVoix}
                  aria-label={ecoute ? "Arrêter la dictée" : "Dicter la question"}
                  title="La voix est transcrite par le service du navigateur (Google ou Microsoft)."
                  className={`flex size-9 shrink-0 items-center justify-center rounded-md border ${ecoute ? "border-danger bg-danger/10 text-danger" : "border-border hover:bg-muted"}`}
                >
                  {ecoute ? <MicOff size={16} /> : <Mic size={16} />}
                </button>
              </>
            ) : null}
            <input
              value={saisie}
              onChange={(e) => setSaisie(e.target.value)}
              maxLength={300}
              placeholder="Votre question…"
              aria-label="Question à l'assistant"
              className="h-9 min-w-0 flex-1 rounded-md border border-border bg-card px-3 text-sm"
            />
            <button type="submit" disabled={enCours || !saisie.trim()} aria-label="Envoyer" className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-50">
              <Send size={15} />
            </button>
          </form>
        </div>
      </Panneau>
    </>
  );
}

function CarteConfirmation({
  confirmation,
  fait,
  enCours,
  confirmer,
}: {
  confirmation: NonNullable<ReponseAssistant["confirmation"]>;
  fait?: string;
  enCours: boolean;
  confirmer: (mode?: string) => void;
}) {
  const montant = "montant" in confirmation ? confirmation.montant : 0;
  // Plus de 500 DT : virement ou chèque (décret-loi 2011-88).
  const [mode, setMode] = useState(confirmation.type === "encaissement" || montant > 500 ? "VIREMENT" : "ESPECES");
  const ligne = (l: string, v: string) => (
    <div key={l} className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{l}</dt>
      <dd className="text-right tabular-nums">{v}</dd>
    </div>
  );
  const choixMode = (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">Paiement</dt>
      <dd>
        <select aria-label="Mode de paiement" value={mode} onChange={(e) => setMode(e.target.value)} className="h-7 rounded border border-border bg-card px-1">
          <option value="ESPECES">Espèces</option>
          <option value="VIREMENT">Virement</option>
          <option value="CHEQUE">Chèque</option>
        </select>
      </dd>
    </div>
  );
  let details: React.ReactNode;
  let action: string;
  switch (confirmation.type) {
    case "facture":
      details = [ligne("Affaire", confirmation.projet), ligne("Montant HT", dt(confirmation.montantHT)), ligne("TVA · échéance", `19 % · ${confirmation.echeance}`)];
      action = "Émettre la facture";
      break;
    case "depense":
    case "recette":
      details = [ligne("Montant", dt(confirmation.montant)), ligne(confirmation.type === "depense" ? "Pour" : "De", confirmation.tiers), ligne("Catégorie", confirmation.categorie), choixMode];
      action = confirmation.type === "depense" ? "Enregistrer la dépense" : "Enregistrer la recette";
      break;
    case "encaissement":
      details = [ligne("Facture", confirmation.numero), ligne("Client", confirmation.client), ligne("Montant", dt(confirmation.montant)), choixMode];
      action = "Encaisser";
      break;
    case "agio":
      details = [ligne("Libellé", confirmation.libelle), ligne("Montant HT", dt(confirmation.montantHT)), ligne("TVA (19 %)", dt(Math.round(confirmation.montantHT * 190) / 1000)), ligne("Déclaration", confirmation.mois)];
      action = "Ajouter les agios";
      break;
    case "rapport":
      details = [ligne("Du mois", confirmation.mois), ligne("Au mois", confirmation.moisFin)];
      action = "Générer le rapport";
      break;
  }
  return (
    <div className="mt-2 space-y-2 rounded-lg border border-border bg-muted/40 p-2.5 text-xs">
      <dl className="space-y-1">{details}</dl>
      {fait ? (
        <p className="font-medium text-success">{fait}</p>
      ) : (
        <button type="button" disabled={enCours} onClick={() => confirmer(mode)} className="h-8 w-full rounded-md bg-primary font-medium text-primary-foreground disabled:opacity-50">
          {action}
        </button>
      )}
    </div>
  );
}
