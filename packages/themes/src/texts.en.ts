export interface ThemeText {
  tagline: string
  hero: string
  emptyColumn: string
  privateHint: string
}

/** English texts of the themes. French lives next to each theme definition. */
export const THEMES_EN: Readonly<Record<string, ThemeText>> = {
  studio: {
    tagline: 'Clear sky, blue and orange',
    hero: 'A clear, real-time retrospective. The link is all you need.',
    emptyColumn: 'Nothing here yet.',
    privateHint: 'Only visible to you until you publish.',
  },
  corporate: {
    tagline: 'Bright, blue, committee-ready',
    hero: 'A structured retrospective, in real time. The link is enough, no account.',
    emptyColumn: 'No notes yet.',
    privateHint: 'Only visible to you until you publish.',
  },
  slate: {
    tagline: 'Dark, sober, focused',
    hero: 'A quiet retro. One link, zero accounts.',
    emptyColumn: 'Nothing to report.',
    privateHint: 'Local draft, published when you decide.',
  },
  paper: {
    tagline: 'Editorial, warm paper, serif',
    hero: 'Take the time to reread the sprint. One link is enough.',
    emptyColumn: 'The page is blank.',
    privateHint: 'Your draft, for your eyes only.',
  },
  minimal: {
    tagline: 'Sober, clear, no distraction',
    hero: 'One retro, one link, zero accounts.',
    emptyColumn: 'No notes.',
    privateHint: 'Only visible to you until you publish.',
  },
  halloween: {
    tagline: 'Crypt, bats and pumpkins',
    hero: 'The board link is the invitation. No account, no ghost to identify.',
    emptyColumn: 'Nothing lurks here... yet.',
    privateHint: 'Write in your crypt, nobody sees.',
  },
  noel: {
    tagline: 'Tree, snow and garlands',
    hero: 'A retro board by the fireside. The link is enough, nobody needs an account.',
    emptyColumn: 'Not a gift under the tree.',
    privateHint: 'Your secret list, visible only to you.',
  },
  cyber: {
    tagline: 'Neon, grid and terminal',
    hero: 'A real-time retro. No account: the link is the key.',
    emptyColumn: 'No data. For now.',
    privateHint: 'Drafts encrypted by... your browser.',
  },
  sakura: {
    tagline: 'Cherry blossoms, soft and bright',
    hero: 'Breathe. Share. The link is enough, no account.',
    emptyColumn: 'The garden is calm.',
    privateHint: 'Your notebook, visible only to you.',
  },
  galactic: {
    tagline: 'Deep space, stars and gold',
    hero: 'A retro across the galaxy. The link is your hyperdrive, no account needed.',
    emptyColumn: 'Empty space, for now.',
    privateHint: 'Your log, readable by you alone until you transmit.',
  },
  buccaneer: {
    tagline: 'Parchment, sea and treasure',
    hero: 'All hands on deck. The link is the map, no account needed.',
    emptyColumn: 'Not a coin in the chest.',
    privateHint: 'Your own log, hidden below deck until you publish.',
  },
  spellbook: {
    tagline: 'Grimoire, sparks and violet ink',
    hero: 'Open the spellbook. The link is the incantation, no account needed.',
    emptyColumn: 'A page still blank.',
    privateHint: 'Your draft, written in invisible ink until you publish.',
  },
  nightrace: {
    tagline: 'Asphalt, neon and a straight line',
    hero: 'Green light. The link is the starting line, no account needed.',
    emptyColumn: 'The track is empty.',
    privateHint: 'Your lap notes, visible only to you before the finish.',
  },
  critters: {
    tagline: 'Meadow, berries and little critters',
    hero: 'The whole gang is here. The link is the clearing, no account needed.',
    emptyColumn: 'Nobody in the tall grass.',
    privateHint: 'Your field notebook, visible only to you until you publish.',
  },
  studiolamp: {
    tagline: 'Desk lamp, pencil and storyboard',
    hero: 'Lights, camera, retro. The link is the set, no account needed.',
    emptyColumn: 'The storyboard is empty.',
    privateHint: 'Your sketches, visible only to you until the screening.',
  },
  kingdoms: {
    tagline: 'Stone, banners and embers',
    hero: 'The royal council is open. The link is the gate, no account needed.',
    emptyColumn: 'The throne room is silent.',
    privateHint: 'Your sealed scroll, readable by you alone until the proclamation.',
  },
  neoncity: {
    tagline: 'Dusk, rain and signs',
    hero: 'The city lights up. The link is the key, no account needed.',
    emptyColumn: 'The streets are empty.',
    privateHint: 'Your file, visible only to you until the broadcast.',
  },
}
