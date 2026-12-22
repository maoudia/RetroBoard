/**
 * The user guide manifest (change user-manual-and-tutorials): every user-facing feature screen of the product, in the
 * order a facilitator meets them. The tour (tests/docs/tour.spec.ts) walks it on a seeded demo board and photographs each
 * step; the guide pages and `pnpm docs:check` are built from it. A step lists the test anchors (`data-testid`) it needs, so
 * a renamed control fails the check with the name of the guide step instead of leaving a stale picture.
 *
 * Plain data on purpose (no functions): it is hashed to tell when the generated guide is older than its manifest.
 */
export type Locale = 'fr' | 'en'
export type Text = Readonly<Record<Locale, string>>

/** What the tour does before the photo. `anchor` ops name a `data-testid`; `demoBoard` creates the seeded board once. */
export type Op =
  | { readonly goto: string | Text }
  | { readonly demoBoard: true }
  | { readonly click: string }
  | { readonly zoomNote: number }
  | { readonly press: string }
  | { readonly fill: readonly [anchor: string, value: string | Text] }
  | { readonly viewport: readonly [width: number, height: number] }

export interface Step {
  /** Stable id: the image file name and the anchor of the step in the guide. */
  readonly id: string
  readonly caption: Text
  /** Operations that bring the app to the state to photograph. */
  readonly ops: readonly Op[]
  /** Test anchors that must be visible for the photo (the check fails when one is gone). */
  readonly anchors: readonly string[]
  /** Photograph this anchor only (an element crop); the whole window when absent. */
  readonly shoot?: string
}

export interface Chapter {
  readonly id: string
  readonly title: Text
  readonly intro: Text
  readonly steps: readonly Step[]
}

const t = (fr: string, en: string): Text => ({ fr, en })

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'create',
    title: t('Créer un board', 'Create a board'),
    intro: t('Un board se crée en quelques secondes: un titre, un format, un thème. Aucun compte n’est nécessaire.', 'A board takes seconds to create: a title, a format, a theme. No account is needed.'),
    steps: [
      { id: 'team', caption: t('Choisis d’abord l’équipe (et un projet si tu veux): ses réglages préparent le formulaire en dessous.', 'Choose your team first (and a project if you like): its defaults prepare the form below.'), ops: [{ goto: '/new' }], anchors: ['team-select', 'team-project'], shoot: 'team-card' },
      { id: 'form', caption: t('Donne un titre au board et choisis un format de rétro.', 'Give the board a title and pick a retro format.'), ops: [{ goto: '/new' }, { fill: ['setup-title', t('Sprint 24', 'Sprint 24')] }], anchors: ['setup-title'] },
      { id: 'steps', caption: t('En mode avancé, la création se fait en six étapes (équipe et titre, format et agenda, votes, actions, accès, récapitulatif) et le « Démarrage rapide » crée le board avec les réglages de l’équipe. Le nombre maximal de participants se règle à l’étape Accès.', 'In advanced mode, creation is six steps (team and title, format and agenda, voting, actions, access, review) and "Quick start" creates the board with the team defaults. The maximum number of participants is set in the Access step.'), ops: [{ goto: '/new' }], anchors: ['setup-title'], shoot: 'setup-form' },
      { id: 'calendar', caption: t('Dépose l’invitation de ta rétro (fichier .ics) ou colle son texte: le titre, la durée et le nombre de participants sont proposés, le déroulé est ajusté à la durée de la réunion. Rien ne quitte ton appareil.', 'Drop the invitation of your retro (an .ics file) or paste its text: the title, the length and the number of participants are proposed and the agenda is sized to the meeting. Nothing leaves your device.'), ops: [{ goto: '/new' }, { click: 'calendar-import' }], anchors: ['calendar-import', 'calendar-drop', 'calendar-paste'], shoot: 'calendar-import' },
      { id: 'theme', caption: t('Le thème est choisi par le facilitateur et vaut pour toute l’équipe.', 'The facilitator picks the theme and the whole team sees it.'), ops: [{ click: 'step-format' }], anchors: ['theme-studio'], shoot: 'setup-form' },
    ],
  },
  {
    id: 'formats',
    title: t('Les pages des formats', 'The format pages'),
    intro: t('Chaque format de rétro a sa page publique, avec ses colonnes et un bouton pour le démarrer.', 'Every retro format has its own public page, with its columns and a button to start it.'),
    steps: [
      { id: 'page', caption: t('La page d’un format montre ses colonnes, les objectifs qu’il sert et sa durée.', 'A format page shows its columns, the goals it suits and how long it takes.'), ops: [{ goto: t('/formats/starfish/', '/en/formats/starfish/') }], anchors: ['format-name', 'format-column', 'format-start'] },
      { id: 'start', caption: t('« Démarrer ce format » ouvre la création d’un board avec ce format déjà choisi.', '"Start this format" opens the board setup with that format already selected.'), ops: [{ click: 'format-start' }, { click: 'step-format' }], anchors: ['template-starfish'] },
    ],
  },
  {
    id: 'whats-new',
    title: t('Les nouveautés', 'What\u2019s new'),
    intro: t('Une page publique liste les dernières versions, tirées du journal des changements du projet.', 'A public page lists the latest releases, taken from the project changelog.'),
    steps: [
      { id: 'page', caption: t('La page Nouveautés liste les dernières versions avec leur date et leurs changements.', 'The What\u2019s new page lists the latest releases with their date and their changes.'), ops: [{ goto: t('/whats-new', '/en/whats-new') }], anchors: ['whats-new', 'release'] },
    ],
  },
  {
    id: 'invite',
    title: t('Inviter l’équipe', 'Invite the team'),
    intro: t('Le lien du board contient la clé de chiffrement: partage-le, c’est tout.', 'The board link carries the encryption key: share it, that is all.'),
    steps: [
      { id: 'share', caption: t('Le panneau Partager donne le lien, le code et le QR code.', 'The Share panel gives the link, the code and the QR code.'), ops: [{ demoBoard: true }, { click: 'btn-share' }], anchors: ['share-url'] },
    ],
  },
  {
    id: 'write',
    title: t('Écrire et publier des idées', 'Write and publish ideas'),
    intro: t('Les idées restent privées tant que tu ne les publies pas.', 'Ideas stay private until you publish them.'),
    steps: [
      { id: 'board', caption: t('Chaque colonne a son champ de saisie en haut, les brouillons restent sur ton appareil.', 'Each column has its own field at the top, drafts stay on your device.'), ops: [{ press: 'Escape' }], anchors: ['board'] },
      { id: 'zoom', caption: t('Un double clic ou un double toucher sur une idée l’agrandit sur ton appareil, les flèches passent à l’idée voisine et Échap referme.', 'A double click or double tap on an idea enlarges it on your device, the arrows move to the next idea and Escape closes it.'), ops: [{ press: 'Escape' }, { zoomNote: 1 }], anchors: ['note-text'] },
      { id: 'take-back', caption: t('Pour changer une idée déjà publiée, ouvre-la dans la zone d’écriture : « Modifier » dans les trois points, ou glisse-la sur la zone ; elle reste sur le board avec ses votes jusqu’à « Enregistrer ». « Remettre dans mes brouillons » la retire du board pour tout le monde et la range en haut de ta pile.', 'To change an idea already published, open it in the writing zone: "Edit" in the three dots, or drag it onto the zone; it stays on the board with its votes until "Save". "Back to my drafts" takes it off the board for everyone and puts it on top of your stack.'), ops: [{ press: 'Escape' }, { click: 'note-menu-*' }, { click: 'edit-*' }], anchors: ['edit-bar-*', 'edit-save-*'] },
      { id: 'published', caption: t('Quand quelqu’un publie, l’activité l’indique (« Alex a publié 4 idées dans Souhaits »), jamais le texte des idées. Une option du board (création, options, ou ton profil pour tes nouveaux boards) en fait aussi une courte notification pour tous ; quand beaucoup publient d’un coup, une seule ligne les résume.', 'When someone publishes, the activity says so ("Alex published 4 ideas to Wish List"), never the text of the ideas. A board option (creation, options, or your profile for your new boards) also makes it a short popup for everyone; when many publish at once, one line sums them up.'), ops: [{ press: 'Escape' }, { click: 'btn-activity' }], anchors: ['activity-panel'], shoot: 'activity-panel' },
      { id: 'group-panel', caption: t('Les trois points d’un groupe donnent les mêmes actions rapides qu’un post-it (couleur, renommer, déplacer, fusionner, dissoudre) ; un groupe s’ouvre dans sa colonne et chaque colonne garde le sien.', 'The three dots on a group give the same quick actions as a note (colour, rename, move, merge, dissolve); a group opens inside its column and each column keeps its own.'), ops: [{ press: 'Escape' }, { click: 'gmenu-menu-*' }, { click: 'gmenu-open-*' }], anchors: ['group-panel'], shoot: 'group-panel' },
    ],
  },
  {
    id: 'agenda',
    title: t('Le déroulé et le minuteur', 'The agenda and the timer'),
    intro: t('Le déroulé découpe la rétro en phases chronométrées.', 'The agenda splits the retro into timed phases.'),
    steps: [
      { id: 'ring', caption: t('L’anneau montre la phase en cours et le temps restant.', 'The ring shows the running phase and the time left.'), ops: [{ click: 'group-close' }], anchors: ['agenda-ring'], shoot: 'agenda-ring' },
      { id: 'panel', caption: t('Le panneau du déroulé permet de démarrer, passer à la phase suivante ou rallonger.', 'The agenda panel starts, skips to the next phase or extends.'), ops: [{ click: 'agenda-ring' }], anchors: ['agenda-panel'] },
      { id: 'empty-review', caption: t('Sans action à revoir, une carte propose de passer à l’écriture ; revenir en arrière replie les zones d’écriture.', 'With no action to review, a card offers to start writing; going back folds the writing areas.'), ops: [{ press: 'Escape' }, { click: 'agenda-ring' }, { click: 'agenda-start' }, { press: 'Escape' }, { click: 'agenda-ring' }, { click: 'agenda-next' }, { press: 'Escape' }], anchors: ['review-nudge'], shoot: 'review-nudge' },
    ],
  },
  {
    id: 'phases',
    title: t('Phases et règles', 'Phases and rules'),
    intro: t('Ce que les participants peuvent faire à chaque phase, et comment l’ajuster.', 'What participants can do in each phase, and how to adjust it.'),
    steps: [
      { id: 'plan', caption: t('En mode avancé, la section « Étapes en détail » des options donne à chaque phase ses interrupteurs : écrire, publier, regrouper, voter, actions, geler.', 'In advanced mode, the "Phases in detail" section of the options gives each phase its switches: write, publish, group, vote, actions, freeze.'), ops: [{ press: 'Escape' }, { click: 'btn-options' }], anchors: ['opt-phases'], shoot: 'opt-phases' },
    ],
  },
  {
    id: 'people',
    title: t('Les participants et le chat', 'Participants and chat'),
    intro: t('Qui est là, qui écrit, et un chat pour se parler sans quitter le board.', 'Who is here, who is typing, and a chat to talk without leaving the board.'),
    steps: [
      { id: 'participants', caption: t('La liste des participants indique qui est connecté et son rôle.', 'The participant list shows who is online and their role.'), ops: [{ press: 'Escape' }, { click: 'btn-participants' }], anchors: ['btn-participants'] },
      { id: 'talk', caption: t('Avec le temps de parole activé, chacun lève la main, l’animateur voit la file dans l’ordre et passe le micro; l’anneau de l’intervenant se vide avec son temps.', 'With talk time on, everyone raises a hand, the facilitator sees the queue in order and passes the mic; the speaker\u2019s ring empties with their time.'), ops: [{ press: 'Escape' }, { click: 'btn-participants' }], anchors: ['btn-participants'] },
      { id: 'look', caption: t('Dans le profil, « Comment les autres me voient » choisit entre icône et nom, nom seul, icône seule ou anonyme, avec un aperçu en direct.', 'In the profile, "How others see me" chooses between icon and name, name only, icon only or anonymous, with a live preview.'), ops: [{ press: 'Escape' }, { click: 'btn-profile' }], anchors: ['persona-picker', 'profile-seen', 'look-preview'], shoot: 'profile-seen' },
      { id: 'chat', caption: t('Le chat du board est chiffré comme le reste ; chacun peut corriger ou retirer ses messages.', 'The board chat is encrypted like everything else; everyone can fix or remove their own messages.'), ops: [{ press: 'Escape' }, { click: 'btn-chat' }], anchors: ['chat-panel', 'chat-input'] },
      { id: 'chat-button', caption: t('Réduit, le chat devient un bouton qui se colle au bord de l’écran le plus proche et reste hors du chemin.', 'Minimised, the chat becomes a button that snaps to the nearest screen edge and stays out of the way.'), ops: [{ click: 'chat-minimize' }], anchors: ['chat-bubble'] },
    ],
  },
  {
    id: 'actions',
    title: t('Le plan d’actions', 'The action plan'),
    intro: t('Les décisions de la rétro deviennent des actions avec un responsable.', 'The decisions of the retro become actions with an owner.'),
    steps: [
      { id: 'drawer', caption: t('Ajoute une action, désigne un responsable et une échéance.', 'Add an action, give it an owner and a due date.'), ops: [{ press: 'Escape' }, { click: 'btn-actions' }], anchors: ['action-text', 'action-add'] },
      { id: 'celebrate', caption: t('Quand une action passe à fait, le thème du board fête l’idée d’une courte animation; un réglage du profil (mode avancé) la coupe.', 'When an action reaches done, the board theme celebrates the idea with a short animation; a profile setting (advanced mode) turns it off.'), ops: [{ press: 'Escape' }, { click: 'btn-profile' }], anchors: ['set-celebrations'], shoot: 'set-celebrations-row' },
    ],
  },
  {
    id: 'notifications',
    title: t('Être prévenu sans rester sur le board', 'Be told without staying on the board'),
    intro: t('Quand tu es dans un autre onglet, RetroBoard te prévient sur l’onglet, puis, si tu le veux, par une notification du système. Tout se décide sur ton appareil: rien n’est envoyé.', 'When you are in another tab, RetroBoard tells you on the tab and, if you want, with a system notification. Everything is decided on your device: nothing is sent.'),
    steps: [
      { id: 'centre', caption: t('Dans le profil (mode avancé), le centre de notifications règle chaque catégorie, ne pas déranger (en image), le niveau de texte et ce qui marche dans ton navigateur.', 'In the profile (advanced mode), the notification centre sets each category, do not disturb (pictured), the level of text and what works in your browser.'), ops: [{ press: 'Escape' }, { click: 'btn-profile' }], anchors: ['notification-centre', 'attn-dnd', 'attn-privacy-full', 'attn-surfaces'], shoot: 'attn-dnd' },
    ],
  },
  {
    id: 'present',
    title: t('Présenter', 'Present'),
    intro: t('Le mode présentation met une colonne en avant pour l’écran de la salle.', 'Presentation mode puts one column forward for the room screen.'),
    steps: [
      { id: 'presenter', caption: t('Le mode présentation agrandit la colonne en cours.', 'Presentation mode enlarges the current column.'), ops: [{ press: 'Escape' }, { click: 'btn-presenter' }], anchors: ['focus-current'] },
    ],
  },
  {
    id: 'export',
    title: t('Exporter et garder une trace', 'Export and keep a record'),
    intro: t('Le rapport de rétro tient dans un seul fichier HTML autonome; chaque fichier se prévisualise avant d\'être enregistré.', 'The retro report fits in one self-contained HTML file; every file is previewed before it is saved.'),
    steps: [
      { id: 'report', caption: t('Le rapport rassemble le podium, les idées par colonne et les actions.', 'The report gathers the podium, the ideas by column and the actions.'), ops: [{ press: 'Escape' }, { click: 'btn-export' }, { click: 'export-report' }], anchors: ['report'] },
      { id: 'preview', caption: t("Avant d'enregistrer, le fichier s'affiche tel que tu le recevras, avec son nom et sa taille.", 'Before saving, the file is shown as you will receive it, with its name and size.'), ops: [{ press: 'Escape' }, { click: 'btn-export' }, { click: 'export-dest-files' }, { click: 'export-csv' }], anchors: ['file-preview-table', 'file-preview-save'] },
      { id: 'slack', caption: t('Le résumé Slack se copie, ou se poste dans un canal avec ton webhook, gardé sur cet appareil.', 'The Slack summary is copied, or posted to a channel with your webhook, kept on this device.'), ops: [{ press: 'Escape' }, { click: 'btn-export' }, { click: 'export-dest-slack' }], anchors: ['slack-webhook', 'slack-post'] },
    ],
  },
  {
    id: 'options',
    title: t('Les options du board', 'Board options'),
    intro: t('Votes, verrouillage, rôles: tout se règle dans les options.', 'Votes, lock, roles: everything is set in the options.'),
    steps: [
      { id: 'options', caption: t('Les options règlent les votes, le verrouillage et qui peut animer.', 'Options set the votes, the lock and who can facilitate.'), ops: [{ press: 'Escape' }, { click: 'btn-options' }], anchors: ['opt-lock', 'opt-votes'] },
    ],
  },
  {
    id: 'modes',
    title: t('Simple et avancé', 'Simple and advanced'),
    intro: t('Deux façons de voir les réglages: simple pour animer vite, avancé pour tout régler.', 'Two ways to see the settings: simple to run a retro fast, advanced to tune everything.'),
    steps: [
      { id: 'simple', caption: t('En mode simple, le profil tient en sept lignes; « Afficher toutes les options » ajoute le reste sur place.', 'In simple mode the profile is seven rows; "Show all options" adds the rest in place.'), ops: [{ press: 'Escape' }, { click: 'btn-profile' }, { click: 'mode-simple' }], anchors: ['retention-summary', 'mode-advanced'] },
      { id: 'more', caption: t('En mode simple, la barre d’outils garde l’essentiel ; « Plus » contient le reste, chaque outil avec son nom.', 'In simple mode the toolbar keeps the essentials; "More" holds the rest, each tool with its name.'), ops: [{ press: 'Escape' }, { click: 'btn-more' }], anchors: ['more-panel'] },
      { id: 'advanced', caption: t('En mode avancé, une recherche trouve un réglage par un mot de son nom, avec ou sans accents.', 'In advanced mode a search finds a setting by a word of its name, with or without accents.'), ops: [{ press: 'Escape' }, { click: 'btn-profile' }, { click: 'mode-advanced' }], anchors: ['settings-search-input', 'profile-look', 'profile-notifications', 'profile-privacy'] },
    ],
  },
  {
    id: 'sync',
    title: t('Garder ses boards partout', 'Keep your boards everywhere'),
    intro: t('Garde tes boards et tes préférences sur tous tes appareils, dans une copie chiffrée que seul toi peux lire, sans compte.', 'Keep your boards and preferences on all your devices, in an encrypted copy only you can read, with no account.'),
    steps: [
      { id: 'shield', caption: t('Le bouclier au début de la barre d\'outils est le bouton de synchronisation : il synchronise d\'un appui, et la première fois il ouvre cette fiche qui explique tout en trois phrases.', 'The shield at the start of the toolbar is the sync button: one press syncs, and the first time it opens this sheet that explains it in three sentences.'), ops: [{ press: 'Escape' }, { click: 'sync-shield' }], anchors: ['sync-sheet', 'sync-path-folder'], shoot: 'sync-sheet' },
      { id: 'pair', caption: t('« Un autre de mes appareils » prend le code court affiché par l\'appareil qui a tes boards : ils arrivent sans compte ni dossier partagé.', '"Another device of mine" takes the short code shown by the device that has your boards: they arrive with no account and no shared folder.'), ops: [{ press: 'Escape' }, { click: 'sync-shield' }, { click: 'sync-path-device' }], anchors: ['pair-join', 'pair-input'], shoot: 'pair-join' },
      { id: 'folder', caption: t('Dans le profil, la section Synchronisation te laisse choisir n\'importe quel dossier : ce qui le transporte d\'un appareil à l\'autre est ton affaire.', 'In the profile, the Sync section lets you pick any folder: what carries it from one device to another is up to you.'), ops: [{ press: 'Escape' }, { click: 'btn-profile' }], anchors: ['sync-section', 'sync-choose'], shoot: 'sync-card' },
      { id: 'onedrive', caption: t('Là où le site le propose, « Se connecter avec Microsoft » garde le coffre chiffré dans le dossier OneDrive de RetroBoard, sans client de synchronisation.', 'Where the site offers it, "Sign in with Microsoft" keeps the encrypted vault in RetroBoard\'s own OneDrive folder, with no sync client.'), ops: [{ press: 'Escape' }, { click: 'btn-profile' }], anchors: ['sync-onedrive', 'sync-onedrive-signin'], shoot: 'sync-onedrive' },
      { id: 'server', caption: t('Sous « Un serveur ou un compte à moi », le coffre peut aller dans un dépôt GitHub privé, un dossier WebDAV, un compartiment S3, un stockage HTTP, Dropbox ou Google Drive.', 'Under "A server or an account of mine", the vault can go to a private GitHub repository, a WebDAV folder, an S3 bucket, an HTTP store, Dropbox or Google Drive.'), ops: [{ press: 'Escape' }, { click: 'btn-profile' }, { click: 'sync-remote-toggle' }, { click: 'sync-remote-webdav' }], anchors: ['sync-remote', 'sync-form-webdav'], shoot: 'sync-remote' },
      { id: 'file', caption: t('Dans la section Synchronisation, « Enregistrer un fichier de coffre » écrit tout le coffre dans un seul fichier chiffré, et « Ouvrir un fichier de coffre » en lit un fait sur un autre appareil : le mot de passe est demandé, puis tes boards apparaissent.', 'In the Sync section, "Save a vault file" writes the whole vault into one encrypted file, and "Open a vault file" reads one made on another device: the password is asked, then your boards appear.'), ops: [{ press: 'Escape' }, { click: 'btn-profile' }], anchors: ['sync-section', 'sync-file'], shoot: 'sync-file' },
    ],
  },
  {
    id: 'keep',
    title: t('Garder ses boards', 'Keep your boards'),
    intro: t('Le service ne garde rien: la copie de ton navigateur est parfois la seule. Voici comment la protéger.', 'The service stores nothing: the copy in your browser is sometimes the only one. Here is how to protect it.'),
    steps: [
      { id: 'protected', caption: t('Dans le profil, la ligne « Boards sur cet appareil » dit si le navigateur les conserve ou peut les effacer.', 'In the profile, the "Boards on this device" row says whether the browser keeps them or may clear them.'), ops: [{ press: 'Escape' }, { click: 'btn-profile' }], anchors: ['durability'], shoot: 'durability' },
    ],
  },
  {
    id: 'estimate',
    title: t('Estimer les tickets d’un board', 'Estimate the tickets of a board'),
    intro: t('Une phase d’estimation dans la rétro ou l’affinage: les tickets sont des notes, chacun a son tour de cartes scellées, et l’estimation retenue reste sur la note. Même board, mêmes personnes, rien n’est envoyé à Jira. Le menu d’une idée propose Estimer, et Estimer plutôt dans une salle, qui ouvre une salle de Scrum Poker contenant déjà cette idée.', 'An estimation phase inside the board: tickets are notes, each gets its own round of sealed cards, and the estimate that is kept stays on the note. Same board, same people, nothing is sent to Jira. The menu of an idea has Estimate, and Estimate in a room instead, which opens a Scrum Poker room already holding that idea.'),
    steps: [
      { id: 'import', caption: t('Options, Importer des tickets: colle une liste (une par ligne, la clé comme PROJ-123 est reconnue) ou un CSV de Jira; une estimation déjà présente est gardée et s’affiche « était 5 » jusqu’à ce qu’un tour décide.', 'Options, Import tickets: paste a list (one per line, a key such as PROJ-123 is recognised) or a Jira CSV; an estimate already there is kept and shows as "was 5" until a round decides.'), ops: [{ press: 'Escape' }, { click: 'btn-options' }, { click: 'opt-tickets' }, { fill: ['tickets-paste', 'PROJ-101 Login form\nPROJ-102 Password reset\nPROJ-103 Export to CSV'] }], anchors: ['tickets-paste', 'tickets-go'] },
      { id: 'start', caption: t('Options, Estimer: choisis les colonnes dont viennent les tickets et le jeu de cartes, puis démarre. Une phase d’estimation est ajoutée à l’agenda, qui n’en avait pas.', 'Options, Estimate: pick the columns the tickets come from and the deck, then start. An estimation phase is added to the agenda, which had none.'), ops: [{ click: 'tickets-go' }, { press: 'Escape' }, { click: 'btn-options' }, { click: 'opt-estimate' }], anchors: ['estimate-start', 'estimate-go'] },
      { id: 'phase', caption: t('Le ticket est sur la table, la file à côté (sur téléphone, derrière « À suivre »), tes cartes en bas. Le facilitateur ouvre le vote, révèle, puis garde une carte, vote encore, met de côté ou découpe.', 'The ticket is on the table, the queue beside it (on a phone, behind "Up next"), your cards at the foot. The facilitator opens the vote, reveals, then keeps a card, votes again, parks it or splits it.'), ops: [{ click: 'estimate-go' }], anchors: ['estimate-phase', 'estimate-queue', 'estimate-ticket'] },
      { id: 'summary', caption: t('Le bilan compte les tickets estimés, mis de côté et à découper, le total des chiffres et les tours joués; Exporter les estimations ouvre l’export sur les estimations seules.', 'The summary counts the tickets estimated, parked and to split, the total of the numbers and the rounds taken; Export the estimates opens the export on the estimates only.'), ops: [], anchors: ['estimate-summary'], shoot: 'estimate-summary' },
    ],
  },
  {
    id: 'poker',
    title: t('Estimer avec le Scrum Poker (bêta)', 'Estimate with Scrum Poker (beta)'),
    intro: t('Une salle de poker pour estimer en équipe: chacun choisit une carte, personne ne voit les autres avant la révélation. Sans compte, chiffré comme un board.', 'A poker room to estimate as a team: everyone picks a card and nobody sees the others until the reveal. No account, encrypted like a board.'),
    steps: [
      { id: 'start', caption: t('Choisis un jeu de cartes (Fibonacci est déjà choisi), puis crée la salle en un clic.', 'Pick a deck (Fibonacci is chosen already), then create the room in one click.'), ops: [{ goto: '/new?kind=poker' }], anchors: ['poker-start', 'poker-deck-fibonacci', 'poker-deck-cards', 'poker-start-action'] },
      { id: 'room', caption: t('La salle tient en un écran: la barre (Inviter ouvre le lien et son QR code), la table et ta main de cartes en bas: les cartes restent cachées jusqu’à la révélation.', 'The room fits one screen: the bar (Invite opens the link and its QR code), the table and your hand of cards at the foot: the cards stay hidden until the reveal.'), ops: [{ goto: '/poker' }, { click: 'poker-start-action' }], anchors: ['poker-invite', 'poker-seats', 'poker-hand'] },
      { id: 'invite', caption: t('Inviter, dans la barre, ouvre le même panneau de partage qu’un board: le lien, son QR code, le code court à dicter, le mot de passe à copier et les modèles de message. Le lien du modérateur n’en fait jamais partie.', 'Invite, in the bar, opens the same share panel as a board: the link, its QR code, the short code to read out, the passcode to copy and the message templates. The moderator link is never in it.'), ops: [{ goto: '/poker' }, { click: 'poker-start-action' }, { click: 'poker-invite' }], anchors: ['share-intro', 'copy-link'] },
      { id: 'stories', caption: t('Le bouton Stories ouvre la liste: ajoute une story, colle une liste (une par ligne, les clés comme PAY-123 sont reconnues) et choisis celle qu’on estime.', 'The Stories button opens the list: add a story, paste a list (one per line, keys such as PAY-123 are recognised) and pick the one being estimated.'), ops: [{ press: 'Escape' }, { click: 'poker-stories-open' }], anchors: ['poker-story-title', 'poker-story-paste'], shoot: 'poker-stories-sheet' },
      { id: 'summary', caption: t('Une fois un tour révélé, Bilan résume la séance: chaque story avec son estimation, le total des chiffres et le nombre de tours qu’il a fallu pour s’accorder. La salle apparaît aussi dans ta bibliothèque, en pause puis terminée quand tout est estimé.', 'Once a round is revealed, Summary sums up the session: each story with its estimate, the total of the numbers and how many rounds it took to agree. The room is also listed in your library, paused and then finished once everything is estimated.'), ops: [{ goto: '/poker' }, { click: 'poker-start-action' }, { click: 'poker-hand' }, { click: 'poker-reveal' }, { click: 'poker-use' }, { click: 'poker-summary-open' }], anchors: ['poker-summary'], shoot: 'poker-summary-sheet' },
      { id: 'velocity', caption: t('Sur un jeu de chiffres, l’estimation retenue s’affiche aussi en jours de travail, d’après la vélocité de l’équipe: 1 point par jour au départ, réglable (1,7 par exemple) sur la page de création ou dans les options de la salle, et mémorisée par l’équipe pour la salle suivante. Le commutateur la masque; un jeu de lettres (T-shirt) n’en montre jamais.', 'On a deck of numbers, the kept estimate is also shown in workdays from the team velocity: 1 point per day to begin with, adjustable (1.7, say) on the creation page or in the room options, and remembered by the team for the next room. The switch hides it; a deck of letters (T-shirt) never shows it.'), ops: [{ goto: '/poker' }, { click: 'poker-start-action' }, { click: 'poker-hand' }, { click: 'poker-reveal' }, { click: 'poker-use' }], anchors: ['poker-days'] },
      { id: 'export', caption: t('Exporter, dans la barre (ou la touche E), sort la séance: Markdown, CSV pour Jira (le nom du champ est le tien), JSON, Confluence, Google, Slack, assistants IA, et un rapport d’estimation que tu peux chiffrer. Estimations seulement ne garde que les stories estimées; Inclure qui a voté quoi est éteint par défaut et se remet à zéro après chaque export.', 'Export, in the bar (or the E key), takes the session out: Markdown, a CSV for Jira (you name the field), JSON, Confluence, Google, Slack, AI assistants, and an estimation report that you can encrypt. Estimates only keeps the estimated stories; Include who voted what is off by default and goes back off after each export.'), ops: [{ goto: '/poker' }, { click: 'poker-start-action' }, { click: 'poker-hand' }, { click: 'poker-reveal' }, { click: 'poker-use' }, { click: 'poker-export-open' }], anchors: ['export-poker-voters', 'export-actions-only'] },
      { id: 'library', caption: t('La salle apparaît dans ta bibliothèque comme un board, avec son type; le filtre sépare les rétros des estimations, et l’entrée se synchronise avec le coffre comme un board.', 'The room is listed in your library like a board, with its kind; the filter separates retros from estimations, and the entry syncs with the vault like a board.'), ops: [{ goto: '/poker' }, { click: 'poker-start-action' }, { goto: '/boards' }], anchors: ['library-kinds'] },
    ],
  },
  {
    id: 'jira',
    title: t('Estimer ses stories Jira', 'Estimate your Jira stories'),
    intro: t('Amène un backlog Jira dans une salle de poker en deux minutes, sans compte ni jeton: copie dans Jira, colle ici, vote, puis saisis les estimations dans Jira.', 'Bring a Jira backlog into a poker room in two minutes, with no account and no token: copy in Jira, paste here, vote, then enter the estimates in Jira.'),
    steps: [
      { id: 'open', caption: t('Dans la liste des stories, Importer depuis Jira ouvre la feuille: colle ce que tu as copié dans Jira, ou ouvre le fichier CSV exporté.', 'In the story list, Import from Jira opens the sheet: paste what you copied in Jira, or open the exported CSV file.'), ops: [{ goto: '/poker' }, { click: 'poker-start-action' }, { click: 'poker-stories-open' }, { click: 'poker-import-open' }], anchors: ['poker-import-paste', 'poker-import-file', 'poker-import-site'], shoot: 'poker-import-sheet' },
      { id: 'preview', caption: t('L’aperçu montre ce qui sera ajouté ou mis à jour et nomme les lignes refusées; le jeu de cartes qui correspond aux estimations existantes est proposé.', 'The preview shows what will be added or updated and names the rows that fail; the deck that fits the existing estimates is offered.'), ops: [{ fill: ['poker-import-paste', 'Story\tDEMO-1\tPay by card\tTo Do\tS\nBug\tDEMO-2\tRefund an order\tTo Do\tM\nTask\tDEMO-3\tLog in\tTo Do\t'] }, { fill: ['poker-import-site', 'https://demo.atlassian.net'] }], anchors: ['poker-import-preview', 'poker-import-counts', 'poker-import-deck', 'poker-import-go'], shoot: 'poker-import-sheet' },
      { id: 'link', caption: t('Importer ajoute les stories; leur clé est un lien qui ouvre le ticket dans Jira, dans un nouvel onglet.', 'Importing adds the stories; each key is a link that opens the issue in Jira in a new tab.'), ops: [{ click: 'poker-import-go' }], anchors: ['poker-stories', 'poker-story-link'], shoot: 'poker-stories-sheet' },
    ],
  },
]

/** Every anchor the tour needs, once each, in first-use order. */
export const anchors = (): string[] => [...new Set(CHAPTERS.flatMap((c) => c.steps.flatMap((s) => [...s.anchors, ...(s.shoot ? [s.shoot] : []), ...s.ops.flatMap((o) => ('click' in o ? [o.click] : 'fill' in o ? [o.fill[0]] : []))])))]

/** Resolves a text in one language. */
export const text = (value: string | Text, locale: Locale): string => (typeof value === 'string' ? value : value[locale])

/** Image file name of a step, the same for every language and variant folder. */
export const imageName = (chapter: Chapter, step: Step): string => `${chapter.id}-${step.id}.webp`

/** Stable hash of the manifest (FNV-1a), written next to the generated guide to tell when it is out of date. */
export function manifestHash(chapters: readonly Chapter[] = CHAPTERS): string {
  const s = JSON.stringify(chapters)
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return (h >>> 0).toString(16).padStart(8, '0')
}
