/**
 * Words of the public Scrum Poker page (change scrum-poker, task 7.1): `/scrum-poker` and `/en/scrum-poker`, prerendered in both languages like the format
 * pages and read by a crawler at their own addresses. They live here, not in the shared dictionaries (the entry budget), and the page is the only reader.
 * Every claim is one the product makes elsewhere (ADR-0042, the guide chapter): nothing here promises more than the code does.
 */
export const LANDING = {
  fr: {
    title: 'Scrum Poker en ligne, chiffré, sans compte | RetroBoard',
    desc: 'Estimez vos stories en équipe : une salle en un clic, des cartes secrètes révélées ensemble, chiffrées de bout en bout, sans compte et sans stockage sur un serveur.',
    h1: 'Scrum Poker privé, sans compte',
    lead: 'Ouvrez une salle en un clic, envoyez le lien, et estimez ensemble. Personne ne voit une carte avant la révélation.',
    start: 'Créer la salle',
    beta: 'Bêta',
    why: 'Pourquoi c’est privé',
    'why.1':
      'Les cartes et les stories sont chiffrées dans votre navigateur avant de partir. La clé est dans le lien, après le #, et n’est jamais envoyée au serveur.',
    'why.2':
      'Le relais ne garde rien : quand le dernier participant part, la salle disparaît. Pas de compte, pas de cookie, pas de traceur.',
    'why.3':
      'Une carte reste scellée jusqu’à la révélation, même pour un client modifié. L’appareil du modérateur détient la clé du tour : c’est la seule personne à qui l’on fait confiance pour ne pas la lire avant l’heure.',
    how: 'Comment ça marche',
    'how.1':
      'Choisissez un jeu de cartes (Fibonacci, T-shirt, puissances de 2, heures et jours, ou le vôtre) et créez la salle.',
    'how.2': 'Partagez le lien, le QR code ou le code court. On rejoint avec un nom, rien d’autre.',
    'how.3':
      'Chacun joue sa carte, le modérateur révèle, la salle voit la moyenne, la médiane, l’accord et les écarts. Relancez un tour ou passez à la story suivante.',
    'how.4': 'À la fin, exportez le bilan en Markdown, en CSV pour un import Jira, en JSON, ou copiez-le en texte.',
    faq: 'Questions fréquentes',
    'q.1': 'Faut-il un compte ?',
    'a.1': 'Non. Un nom suffit pour rejoindre une salle, et le modérateur n’a rien à créer non plus.',
    'q.2': 'Combien de personnes peuvent jouer ?',
    'a.2': 'Jusqu’à 20 votants par salle. Les personnes en plus regardent sans carte.',
    'q.3': 'Le serveur voit-il mes stories ou mes votes ?',
    'a.3':
      'Non : il ne voit que du texte chiffré, sa taille et son moment. Il ne sait pas que c’est une salle de poker, et il ne garde rien.',
    'q.4': 'Puis-je protéger la salle par un mot de passe ?',
    'a.4':
      'Oui. Le mot de passe de la salle se fabrique sur la page de départ, reste dans votre coffre local et n’est jamais dans le lien.',
    'q.5': 'Et Jira ?',
    'a.5':
      'Importez vos tickets depuis un export CSV, estimez, puis copiez ou exportez les estimations avec leurs clés. Rien n’est envoyé à Jira par RetroBoard : c’est un copier-coller de votre part.',
    'q.6': 'Est-ce gratuit ?',
    'a.6': 'Oui, sans offre payante ni limite cachée : tout ce que cette page décrit est inclus.',
    app: 'RetroBoard : Scrum Poker',
    nav: 'Navigation',
    privacy: 'Cette page ne collecte rien : pas de statistique, pas de cookie.',
  },
  en: {
    title: 'Online Scrum Poker, encrypted, no account | RetroBoard',
    desc: 'Estimate stories as a team: a room in one click, secret cards revealed together, end-to-end encrypted, no account and nothing stored on a server.',
    h1: 'Private Scrum Poker, no account',
    lead: 'Open a room in one click, send the link and estimate together. Nobody sees a card before the reveal.',
    start: 'Create the room',
    beta: 'Beta',
    why: 'Why it is private',
    'why.1':
      'Cards and stories are encrypted in your browser before they leave it. The key is in the link, after the #, and is never sent to the server.',
    'why.2':
      'The relay keeps nothing: when the last participant leaves, the room is gone. No account, no cookie, no tracker.',
    'why.3':
      'A card stays sealed until the reveal, even from a modified client. The moderator’s device holds the key of the round: that person is the only one trusted not to read it early.',
    how: 'How it works',
    'how.1': 'Pick a deck (Fibonacci, T-shirt, powers of two, hours and days, or your own) and create the room.',
    'how.2': 'Share the link, the QR code or the short code. People join with a name, nothing else.',
    'how.3':
      'Everyone plays a card, the moderator reveals, and the room sees the average, the median, the agreement and the outliers. Vote again or move to the next story.',
    'how.4': 'At the end, export the summary as Markdown, as CSV for a Jira import, as JSON, or copy it as text.',
    faq: 'Frequently asked questions',
    'q.1': 'Do I need an account?',
    'a.1': 'No. A name is enough to join a room, and the moderator has nothing to create either.',
    'q.2': 'How many people can play?',
    'a.2': 'Up to 20 voters per room. Anyone beyond that watches without a card.',
    'q.3': 'Does the server see my stories or my votes?',
    'a.3':
      'No: it sees only ciphertext, its size and its timing. It does not know the room is a poker room, and it keeps nothing.',
    'q.4': 'Can I protect the room with a passcode?',
    'a.4': 'Yes. The passcode is made on the start page, stays in your local vault and is never in the link.',
    'q.5': 'What about Jira?',
    'a.5':
      'Import your tickets from a CSV export, estimate, then copy or export the estimates with their keys. RetroBoard sends nothing to Jira: you paste it yourself.',
    'q.6': 'Is it free?',
    'a.6': 'Yes, with no paid tier and no hidden limit: everything this page describes is included.',
    app: 'RetroBoard: Scrum Poker',
    nav: 'Navigation',
    privacy: 'This page collects nothing: no analytics, no cookie.',
  },
} as const

export type LandingKey = keyof typeof LANDING.fr
export const FAQ = [1, 2, 3, 4, 5, 6] as const
