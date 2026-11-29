// Protocole de messages entre les pages et le script d'arrière-plan.
// Le script d'arrière-plan est le seul à accéder au stockage.

import type { Domaine, Dossier, EtatRattachement, Rattachement } from "./types";

export type Requete =
  | { type: "listerDomainesEtDossiers" }
  | { type: "rattachementDuMailAffiche" }
  | { type: "rattachementDuMail"; messageId: number }
  | {
      type: "rattacher";
      messageId: number;
      domaineId: string;
      dossierId?: string;
      etat: EtatRattachement;
    }
  | { type: "creerDossier"; domaineId: string; nom: string }
  | { type: "changerEtat"; rattachementId: string; etat: EtatRattachement }
  | { type: "ouvrirMesDossiers" };

export interface DomainesEtDossiers {
  domaines: Domaine[];
  dossiers: Dossier[];
}

export interface InfoRattachement {
  rattachements: (Rattachement & { domaine?: Domaine; dossier?: Dossier })[];
}

/** Envoie une requête au script d'arrière-plan. */
export function envoyer<T = unknown>(req: Requete): Promise<T> {
  return messenger.runtime.sendMessage(req);
}
