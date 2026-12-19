// Données fictives pour les captures de la page de présentation (scripts/captures.mjs).
// Rien de réel : personnes, dossiers et mails sont inventés. Remplace l'arrière-plan d'Argos :
// les pages appellent messenger.runtime.sendMessage, qui répond ici.
(() => {
  const P = new URLSearchParams(location.search);
  localStorage.setItem("argos.apparence", P.get("theme") || "native");
  localStorage.setItem("argos.ficheTuile", "conversations");
  localStorage.setItem("argos.sectionsFiche", JSON.stringify({ notes: true, taches: true, conversations: true, documents: true }));
  const j = (n) => new Date(Date.now() + n * 864e5).toISOString();
  const jour = (n) => j(n).slice(0, 10);
  const domaines = [
    { id: "rpdm", nom: "RPDM2", couleur: "#1d6fd8", icone: "ecole", ordre: 1, deplacements: true, dossierGeneralId: "g1", description: "",
      champs: [{ id: "etab", label: "Établissement", type: "etablissement" }, { id: "visite", label: "Prochaine visite", type: "date", echeance: true, apresEcheance: "suivante" }, { id: "statut", label: "Statut", type: "choix", options: ["Projet", "Suivi", "Bilan"] }] },
    { id: "labo", nom: "Labomaths", couleur: "#15803d", icone: "calculatrice", ordre: 2, dossierGeneralId: "g2", champs: [{ id: "coord", label: "Coordonnateur", type: "texte" }] },
    { id: "ppcr", nom: "PPCR", couleur: "#7c3aed", icone: "calendrier", ordre: 3, dossierGeneralId: "g3", champs: [{ id: "date", label: "Date du rendez-vous", type: "date", echeance: true, apresEcheance: "clore" }] },
  ];
  const d = (id, domaineId, nom, valeurs = {}, notes = "") => ({ id, domaineId, nom, etat: "actif", valeurs, notes, creeLe: j(-60), modifieLe: j(-2) });
  const dossiers = [
    d("g1", "rpdm", "Général"), d("g2", "labo", "Général"), d("g3", "ppcr", "Général"),
    d("hugo", "rpdm", "Collège Victor Hugo", { etab: "0450000A", visite: jour(2), statut: "Suivi" },
      "## Visite du 12\n- [x] Préparer l'ordre du jour\n- [ ] Envoyer le compte rendu\n\nProgression sur les fractions : passer de $\\frac{1}{2}$ à $\\frac{3}{4}$."),
    d("curie", "rpdm", "Collège Marie Curie", { visite: jour(9), statut: "Projet" }),
    d("labo-v", "labo", "Labo du bassin de Vierzon", { coord: "Mme Leblanc" }),
    d("labo-o", "labo", "Labo Orléans Nord"),
    d("rdv", "ppcr", "Rendez-vous de carrière — 1er échelon", { date: jour(1) }),
  ];
  const dep = (id, n, objet, etapes, km, om, frais, estimes) => ({ id, date: jour(n), objet, depart: { type: "domicile" }, etapes, retour: true, km, ...(estimes ? { kmEstimes: true } : {}), om, frais, creeLe: j(-30), modifieLe: j(-1) });
  const deplacements = [
    { deplacement: dep("p1", 4, "Visite de classe", [{ uai: "0450000A", libelle: "Collège Victor Hugo, Orléans", lat: 47.9, lon: 1.9 }], 18, "a_demander", "a_saisir", true), dossierId: "hugo", dossier: "Collège Victor Hugo", domaineId: "rpdm", aussi: [] },
    { deplacement: dep("p2", -6, "Conseil pédagogique", [{ libelle: "Chartres", lat: 48.45, lon: 1.49 }, { libelle: "Dreux", lat: 48.74, lon: 1.37 }], 214, "valide", "a_saisir"), dossierId: "curie", dossier: "Collège Marie Curie", domaineId: "rpdm", aussi: [] },
    { deplacement: dep("p3", -20, "Séance labo", [{ libelle: "Vierzon", lat: 47.22, lon: 2.07 }], 162, "permanent", "rembourse"), dossierId: "labo-v", dossier: "Labo du bassin de Vierzon", domaineId: "labo", aussi: [] },
  ];
  const taches = [
    { id: "t1", texte: "Envoyer le compte rendu de visite", echeance: jour(0), creeLe: j(-3) },
    { id: "t2", texte: "Préparer : conseil pédagogique", echeance: jour(3), creeLe: j(-1) },
    { id: "t3", texte: "Relire la progression de 5e", creeLe: j(-5), faiteLe: j(-1) },
  ];
  const conv = (id, sujet, qui, n) => ({ id, sujet, messageIds: [id], participants: qui, dernierMail: j(-n), comptes: [] });
  const ligne = (id, dossierId, etat, c, n = 0) => {
    const dossier = dossiers.find((x) => x.id === dossierId);
    return { id, conversationId: c.id, dossierId, domaineId: dossier.domaineId, etat, etatDepuis: j(-n), conversation: c, dossier, domaine: domaines.find((x) => x.id === dossier.domaineId) };
  };
  const c1 = conv("c1", "Visite en classe de 5e", ["Claire Martin <c.martin@ex.fr>", "Paul Roche <p.roche@ex.fr>"], 0);
  const c2 = conv("c2", "Ordre du jour du conseil pédagogique", ["Paul Roche <p.roche@ex.fr>"], 1);
  const c3 = conv("c3", "Séance labo : les grandeurs", ["Anne Leblanc <a.leblanc@ex.fr>"], 2);
  const c4 = conv("c4", "Compte rendu à relire", ["Julie Faure <j.faure@ex.fr>"], 9);
  const c5 = conv("c5", "Dates des évaluations communes", ["Claire Martin <c.martin@ex.fr>"], 12);
  const c6 = conv("c6", "Projet fractions : bilan de période", ["Paul Roche <p.roche@ex.fr>"], 40);
  const mail = (id, auteur, sujet, n, deMoi = false) => ({ headerMessageId: id, auteur, destinataires: ["moi@ac-orleans-tours.fr"], date: j(-n), sujet, deMoi });
  const R = {
    listerDomainesEtDossiers: { domaines, dossiers },
    listerContacts: [], listerComptes: [],
    etatIgn: { actif: true, permission: true },
    lieuxDeplacement: { domicile: { libelle: "Olivet", lat: 47.86, lon: 1.9 }, rectorat: { libelle: "Rectorat, Orléans", lat: 47.9, lon: 1.91 },
      administratives: [{ roleId: "r1", fonction: "IA-IPR de mathématiques", lieu: { libelle: "Rectorat, Orléans", lat: 47.9, lon: 1.91 }, domaines: ["ppcr"], principal: true },
        { roleId: "r2", fonction: "Chargée de mission RPDM2", lieu: { libelle: "Lycée Pothier, Orléans", lat: 47.9, lon: 1.9 }, domaines: ["rpdm"], principal: false }] },
    profil: { prenom: "Camille", nom: "Durand", roles: [
      { id: "r1", fonction: "IA-IPR de mathématiques", lieu: { libelle: "Rectorat, Orléans", lat: 47.9, lon: 1.91 }, domaines: ["ppcr"], principal: true },
      { id: "r2", fonction: "Chargée de mission RPDM2", lieu: { libelle: "Lycée Pothier, Orléans", lat: 47.9, lon: 1.9 }, domaines: ["rpdm"], principal: false }] },
    listerDeplacements: deplacements,
    deplacementsDuDossier: deplacements.filter((l) => l.dossierId === "hugo"),
    annuaire: [
      { contact: { email: "c.martin@ex.fr", nomAffiche: "Claire Martin", nom: "Martin", prenom: "Claire", telephone: "02 38 00 00 00", roles: [{ fonction: "Principale", lieu: "Collège Victor Hugo" }], creeLe: j(-30), modifieLe: j(-2) },
        mails: 4, dernier: j(0), dossiers: [{ id: "hugo", nom: "Collège Victor Hugo", domaineId: "rpdm" }], domaineIds: ["rpdm"] },
      { contact: { email: "a.leblanc@ex.fr", nomAffiche: "Anne Leblanc", nom: "Leblanc", prenom: "Anne", telephone: "", roles: [], creeLe: j(-20), modifieLe: j(-5) },
        mails: 2, dernier: j(-2), dossiers: [{ id: "labo-v", nom: "Labo du bassin de Vierzon", domaineId: "labo" }], domaineIds: ["labo"] },
    ],
    listerEtablissements: { etablissements: [{ uai: "0450000A", nom: "Collège Victor Hugo", type: "Collège", nature: "COLLEGE", section: false, statut: "Public", adresse: "", codePostal: "45000", commune: "Orléans", departement: "Loiret", telephone: "", mail: "", web: "", educationPrioritaire: "", caracteristiques: [], bassin: "", onisep: "" }], majLe: j(-3) },
    lireReglages: { apparence: P.get("theme") || "native", delaiRelanceJours: 7, delaiEcheanceJours: 7, seuilDiffusion: 15, joursAClasser: 14, debutAClasser: "", rappelSauvegardeJours: 14, derniereSauvegarde: j(-1), modeOptions: "expert", reglesIntegrees: { uai: true, role: true, personne: true, compte: true, diffusion: true } },
    vueAujourdhui: { chiffres: { enAttente: 6, semaine: { classees: 14, faites: 9, tachesFaites: 3, deplacements: 2, km: 186 } }, aTraiter: [ligne("r1", "hugo", "a_traiter", c1), ligne("r2", "hugo", "a_traiter", c2, 1), ligne("r3", "labo-v", "a_traiter", c3, 2)], relances: [ligne("r4", "curie", "en_attente", c4, 9)], delaiJours: 7,
      echeances: [{ dossier: dossiers[7], domaine: domaines[2], champ: "Date du rendez-vous", champId: "date", date: jour(1), jours: 1 }, { dossier: dossiers[3], domaine: domaines[0], champ: "Prochaine visite", champId: "visite", date: jour(2), jours: 2 }, { dossier: dossiers[4], domaine: domaines[0], champ: "Prochaine visite", champId: "visite", date: jour(6), jours: 6 }],
      delaiEcheanceJours: 7, classeesParRegle: [], reglesEnPause: [], rendezVousSupprimes: [],
      taches: [{ tache: taches[0], dossierId: "hugo", dossier: "Collège Victor Hugo", domaine: domaines[0] }] },
    aClasser: { jours: 14, debut: "", debutEffectif: "", seuilDiffusion: 15, apprentissage: { propositions: [], promotions: [] }, groupes: [
      { cle: "k1", sujet: "Inscription au stage « Enseigner l'algorithmique »", mails: [mail("k1", "Formation continue <dafpen@ex.fr>", "Inscription", 0)], dernier: j(0), diffusion: false, ecarte: false, suggestions: [{ dossierId: "g2", raison: "règle « Formations »", force: "sure", source: { cle: "regle:a", nom: "Formations" } }] },
      { cle: "k2", sujet: "Question sur la progression de 4e", mails: [mail("k2", "Claire Martin <c.martin@ex.fr>", "Question", 0), mail("k2b", "Moi <moi@ac-orleans-tours.fr>", "Re: Question", 0, true)], dernier: j(0), diffusion: false, ecarte: false, suggestions: [{ dossierId: "hugo", raison: "Claire Martin y figure (6 mails)", force: "sure", source: { cle: "personne:c", nom: "Claire Martin" } }, { dossierId: "curie", raison: "Claire Martin y figure (2 mails)", force: "probable", source: { cle: "personne:c", nom: "Claire Martin" } }] },
      { cle: "k4", sujet: "Réunion des coordonnateurs de bassin", mails: [mail("k4", "Anne Leblanc <a.leblanc@ex.fr>", "Réunion", 3)], dernier: j(-3), diffusion: false, ecarte: false, suggestions: [{ dossierId: "labo-v", raison: "Anne Leblanc y figure (5 mails)", force: "sure", source: { cle: "personne:a", nom: "Anne Leblanc" } }] },
      { cle: "k5", sujet: "Question d'un parent d'élève", mails: [mail("k5", "Inconnu <parent@ex.fr>", "Question", 5)], dernier: j(-5), diffusion: false, ecarte: false, suggestions: [] },
      { cle: "k3", sujet: "Lettre d'information du réseau", mails: [mail("k3", "Réseau <ne-pas-repondre@ex.fr>", "Lettre", 1)], dernier: j(-1), diffusion: true, raisonDiffusion: "Automatique", ecarte: false, suggestions: [] },
    ] },
    resumeDomaine: [{ dossier: dossiers[3], aTraiter: 2, enAttente: 1, total: 6, activite: j(0) }, { dossier: dossiers[4], aTraiter: 0, enAttente: 1, total: 3, activite: j(-3) },
      { dossier: dossiers[5], aTraiter: 1, enAttente: 0, total: 4, activite: j(-1) }, { dossier: dossiers[6], aTraiter: 0, enAttente: 0, total: 2, activite: j(-9) },
      { dossier: dossiers[7], aTraiter: 0, enAttente: 0, total: 1, activite: j(-2) }],
    conversationsDuDossier: [ligne("r1", "hugo", "a_traiter", c1), ligne("r2", "hugo", "en_attente", c2, 1), ligne("r5", "hugo", "pour_info", c5, 12), ligne("r6", "hugo", "fait", c6, 40)],
    documentsDuDossier: [{ nom: "Compte-rendu-visite.pdf", taille: 412000, contentType: "application/pdf", genre: "pdf", headerMessageId: "c1", partName: "1.2", messageId: 1, date: j(-1), auteur: "Claire Martin <c.martin@ex.fr>", deMoi: false, sujet: "Visite en classe de 5e", exemplaires: 2, masque: false },
      { nom: "Progression-5e.ods", taille: 38000, contentType: "application/vnd.oasis.opendocument.spreadsheet", genre: "tableur", headerMessageId: "c2", partName: "1.3", messageId: 2, date: j(-4), auteur: "Paul Roche <p.roche@ex.fr>", deMoi: false, sujet: "Ordre du jour", exemplaires: 1, masque: false },
      { nom: "Seance-fractions.odt", taille: 52000, contentType: "application/vnd.oasis.opendocument.text", genre: "texte", headerMessageId: "c2", partName: "1.4", messageId: 2, date: j(-6), auteur: "Moi <moi@ac-orleans-tours.fr>", deMoi: true, sujet: "Ordre du jour", exemplaires: 1, masque: false }],
    prendreFicheDemandee: P.get("vue"),
    infosMiseAJour: { version: "1.0.0", derniere: null, enAttente: null, instantanes: [] },
    listerRegles: [], listerSuggestionsEcartees: [],
    etatModeBase: { dev: false, illisible: null },
    etatAssistant: { actif: true, cle: "…9f3a", modele: "albert-large", modeles: [{ id: "albert-large", contexte: 128000 }, { id: "albert-small", contexte: 64000 }], exclus: [], permission: true,
      journal: [{ le: j(-1), objet: "Rapport : Collège Jean Moulin", caracteres: 4210, modele: "albert-large", ok: true }] },
    preparerRapport: { jeton: "x", objet: "Rapport", texte: "Tu aides un personnel de l'Éducation nationale…\n\n----------\n\nDomaine : RPDM2\nDossier : Collège Jean Moulin (état : actif)\n\n## Champs\n- Établissement : Collège Jean Moulin, Tours\n\n## Conversations (2)\n\n### Visite en classe de 5e\nÉtat : À traiter depuis le 4 décembre 2026 ; dernier mail le 5 décembre 2026.", caracteres: 1234, mails: 0, tronque: false },
    statistiques: { dossiers: { actif: 12, veille: 3, clos: 5, archive: 2 }, conversations: { a_traiter: 7, en_attente: 4, pour_info: 9, fait: 31 }, conversationsSuivies: 48,
      taches: { aFaire: 6, enRetard: 2, faites: 14 }, echeances: { aVenir: 3, depassees: 1, faites: 9, delai: 7 }, rendezVous: 5, contacts: 212,
      domaines: domaines.map((d, i) => ({ domaine: d, dossiers: 6 - i, aTraiter: 3 - i, enAttente: i + 1, taches: 2 * i })),
      periode: "12s", domaineId: "", tousDomaines: domaines, pas: "semaine", journalDepuis: jour(-90), deplacements: { nombre: 14, km: 862 },
      debut: jour(-7 * 11 - ((new Date().getDay() + 6) % 7)),
      tranches: Array.from({ length: 12 }, (_, i) => ({ debut: jour(-7 * (11 - i) - ((new Date().getDay() + 6) % 7)), classees: [3,5,2,8,6,4,9,7,5,10,6,4][i], faites: [1,2,0,3,4,2,5,3,2,6,4,1][i], tachesFaites: [0,1,1,2,0,3,2,1,4,2,3,2][i], echeancesFaites: [1,0,0,1,2,0,1,0,1,2,0,1][i], deplacements: [1,2,0,1,2,1,0,2,1,2,1,1][i], km: [48,130,0,62,118,55,0,141,73,120,60,55][i] })),
      classement: { aLaMain: 41, parRegle: 12, corrections: 2, suggestions: [{ sorte: "personne", proposees: 30, acceptees: 21, refusees: 3 }, { sorte: "uai", proposees: 12, acceptees: 11, refusees: 0 }], regles: { total: 5, actives: 4, automatiques: 2, enPause: 1 } },
      delais: { reponseMoyenne: 3.4, reponseMediane: 2.1, echantillon: 18, attentes: [{ conversationId: "c4", sujet: "Compte rendu à relire", dossierId: "curie", dossier: "Collège Marie Curie", domaine: domaines[0], depuis: j(-9) }] } },
    etatStockage: { stores: [["domaines","Domaines",3,2100],["dossiers","Dossiers (notes, tâches, rendez-vous)",42,48000],["conversations","Conversations",380,610000],["rattachements","Rattachements",402,96000],["contacts","Annuaire (personnes)",212,88000],["etablissements","Établissements (liste téléchargée)",678,410000],["reglages","Réglages et journaux",31,240000],["instantanes","Copies automatiques",5,6200000]].map(([nom,libelle,nombre,taille]) => ({ nom, libelle, nombre, taille })),
      reglages: [{ cle: "agendaCache", libelle: "Copie des agendas Google", taille: 150000 }, { cle: "journalClassement", libelle: "Journal des classements (90 jours)", taille: 60000 }],
      copies: [{ id: "i1", le: j(-1), raison: "avant la mise à jour 1.2.99.1", versionArgos: "1.1.99.1", taille: 1300000 }],
      etablissementsMajLe: j(-12), derniereSauvegarde: j(-3), schema: 2, installeLe: j(-40), menage: { cacheAgendas: 150000, anciennesCopies: 4900000, ecartes: 23 } },
    // Agendas et tâches (1.2, 1.3) : pas d'agenda Google dans les captures, quelques tâches fictives.
    listerAgendas: [], rendezVousDuDossier: [], tachesDuDossier: taches,
    // Options (aperçu local, npm run apercu) : profil, comptes, sauvegardes, IGN…
    profil: { prenom: "Camille", nom: "Durand", telephone: "02 38 00 00 01",
      roles: [{ id: "role1", fonction: "IA-IPR de mathématiques", lieu: { libelle: "Rectorat d'Orléans-Tours" }, domaines: ["rpdm"], principal: true }] },
    lieuxDeplacement: { administratives: [{ roleId: "role1", fonction: "IA-IPR de mathématiques", lieu: { libelle: "Rectorat d'Orléans-Tours" }, domaines: ["rpdm"], principal: true }] },
    listerComptes: [
      { id: "moi@ac-orleans-tours.fr", nomThunderbird: "moi@ac-orleans-tours.fr", adresses: ["moi@ac-orleans-tours.fr"], suivi: true, nom: "Académie", couleur: "#1d6fd8", parDefaut: true },
      { id: "moi@univ-orleans.fr", nomThunderbird: "moi@univ-orleans.fr", adresses: ["moi@univ-orleans.fr"], suivi: true, nom: "Université", couleur: "#b3478c", parDefaut: false },
    ],
    messageries: [{ id: "m1", nom: "Zulip", url: "https://zulip.example.fr", icone: "bulles", barre: true }],
    sauvegardesMail: { machine: { id: "mac", nom: "Mac" }, recues: [] },
    phraseSauvegarde: null, sauvegardeAvantMaj: true,
    listerCorrespondancesTb: [{ id: "tb1", compte: "moi@ac-orleans-tours.fr", chemin: "/INBOX/Collèges/Hugo", nom: "Hugo", dossierId: "hugo", creeLe: j(-20), vuLe: j(0) }],
    statsSuggestions: [{ sorte: "personne", proposees: 30, acceptees: 21, refusees: 3 }, { sorte: "uai", proposees: 12, acceptees: 11, refusees: 0 }],
    etatIgn: { actif: false, permission: false, choisi: false },
    // Fenêtre « Attribuer… » / « Classer… » : suggestions pour la conversation, dossiers récents.
    aideClasser: { suggestions: [{ dossierId: "curie", raison: "Paul Roche y figure (4 mails)", force: "sure", source: { cle: "personne:p", nom: "Paul Roche" }, nom: "Collège Marie Curie", domaine: domaines[0], general: false }],
      recents: ["hugo", "labo-v"] },
    toutesLesTaches: taches.map((t) => ({ tache: t, dossierId: "hugo", dossier: "Collège Victor Hugo", domaine: domaines[0] })),
  };
  window.messenger = {
    runtime: {
      // Requête sans réponse préparée (une modification, le plus souvent) : rien n'est enregistré.
      sendMessage: async (r) => {
        // Modifications d'un dossier : la copie du dossier est renvoyée à jour (rien n'est gardé au rechargement).
        if (r.type === "echeanceFaite" || r.type === "modifierDossier") {
          const d = structuredClone(dossiers.find((x) => x.id === r.dossierId) ?? null);
          if (!d) return null;
          if (r.type === "modifierDossier") Object.assign(d, r.modifs, { valeurs: { ...d.valeurs, ...(r.modifs.valeurs ?? {}) } });
          else if (r.faite) d.echeancesFaites = { ...(d.echeancesFaites ?? {}), [r.champId]: { date: r.date, faiteLe: new Date().toLocaleDateString("sv-SE") } };
          Object.assign(dossiers.find((x) => x.id === r.dossierId), d);
          return d;
        }
        // Statistiques : la période et le domaine choisis sont rendus tels quels (les chiffres restent ceux de 12 semaines).
        if (r.type === "statistiques") {
          const st = structuredClone(R.statistiques);
          st.domaineId = r.domaineId ?? "";
          if (r.periode === "4s") Object.assign(st, { periode: "4s", tranches: st.tranches.slice(-4), debut: st.tranches[8].debut });
          if (r.periode === "annee") {
            const a = new Date().getMonth() >= 8 ? new Date().getFullYear() : new Date().getFullYear() - 1;
            const mois = [];
            for (let d = new Date(a, 8, 1, 12); d <= new Date(); d.setMonth(d.getMonth() + 1)) mois.push(d.toLocaleDateString("sv-SE"));
            Object.assign(st, { periode: "annee", pas: "mois", debut: mois[0], tranches: mois.map((debut, i) => ({ debut, classees: 20 + 7 * i, faites: 9 + 3 * i, tachesFaites: 4 + i, echeancesFaites: 2 + (i % 3), deplacements: 3 + (i % 4), km: 180 + 40 * i })) });
          }
          return st;
        }
        if (!(r.type in R)) console.info(`[données fictives] requête sans réponse : ${r.type}`);
        return structuredClone(R[r.type] ?? null);
      },
      onMessage: { addListener() {} }, getManifest: () => ({ version: "1.0.0" }),
      getBrowserInfo: async () => ({ name: "Thunderbird", version: "128.5.0" }), getPlatformInfo: async () => ({ os: "mac", arch: "aarch64" }),
    },
    permissions: { contains: async () => false, request: async () => false, remove: async () => true },
    messages: { getAttachmentFile: async () => { throw new Error("capture"); } },
  };
})();
