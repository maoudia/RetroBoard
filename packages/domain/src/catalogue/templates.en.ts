/** English texts of the retro formats, keyed by template id. Columns keep the order of the French source. */
export interface TemplateText {
  name: string
  description: string
  columns: readonly { title: string; subtitle: string }[]
}

export const TEMPLATES_EN: Readonly<Record<string, TemplateText>> = {
  'start-stop-continue': {
    name: 'Start / Stop / Continue',
    description: 'The classic: what we start, what we stop, what we keep.',
    columns: [
      { title: 'Start', subtitle: 'To begin' },
      { title: 'Stop', subtitle: 'To stop' },
      { title: 'Continue', subtitle: 'To keep' },
    ],
  },
  'went-well': {
    name: 'Went well / To improve',
    description: 'A sober team check-in: what worked, what could be better, open questions.',
    columns: [
      { title: 'Went well', subtitle: 'To keep' },
      { title: 'To improve', subtitle: 'What could be better' },
      { title: 'Questions', subtitle: 'What we want to clarify' },
    ],
  },
  daki: {
    name: 'DAKI',
    description: 'Drop, Add, Keep, Improve: a decision frame to arbitrate fast.',
    columns: [
      { title: 'Drop', subtitle: 'We abandon' },
      { title: 'Add', subtitle: 'We add' },
      { title: 'Keep', subtitle: 'We keep' },
      { title: 'Improve', subtitle: 'We improve' },
    ],
  },
  'mad-sad-glad': {
    name: 'Mad / Sad / Glad',
    description: "Puts words on the team's feelings, useful after a tense sprint.",
    columns: [
      { title: 'Mad', subtitle: 'What annoys us' },
      { title: 'Sad', subtitle: 'What disappoints us' },
      { title: 'Glad', subtitle: 'What makes us happy' },
    ],
  },
  '4ls': {
    name: 'The 4 Ls',
    description: 'Liked, Learned, Lacked, Longed for: a balanced review with a learning angle.',
    columns: [
      { title: 'Liked', subtitle: 'What we enjoyed' },
      { title: 'Learned', subtitle: 'What we learned' },
      { title: 'Lacked', subtitle: 'What was missing' },
      { title: 'Longed for', subtitle: 'What we dream of' },
    ],
  },
  sailboat: {
    name: 'Sailboat',
    description: 'The wind pushes, anchors slow us down, rocks threaten, the island is the goal.',
    columns: [
      { title: 'Wind', subtitle: 'What moves us forward' },
      { title: 'Anchors', subtitle: 'What slows us down' },
      { title: 'Rocks', subtitle: 'Risks ahead of us' },
      { title: 'Island', subtitle: 'Our goal' },
    ],
  },
  weather: {
    name: 'Weather',
    description: 'Clear sky, warm air, sandbags, storm: a visual tour of the situation.',
    columns: [
      { title: 'Clear sky', subtitle: 'What goes well' },
      { title: 'Warm air', subtitle: 'What lifts us up' },
      { title: 'Sandbags', subtitle: 'What weighs us down' },
      { title: 'Storm', subtitle: 'Risks to come' },
    ],
  },
  starfish: {
    name: 'Starfish',
    description: 'Five levels of intensity: finer than Start/Stop/Continue.',
    columns: [
      { title: 'Keep', subtitle: 'We keep' },
      { title: 'Less', subtitle: 'Less of' },
      { title: 'More', subtitle: 'More of' },
      { title: 'Start', subtitle: 'We start' },
      { title: 'Stop', subtitle: 'We stop' },
    ],
  },
  'kudos-lab': {
    name: 'Kudos & ideas',
    description: 'Short and positive: thanks, wins, ideas to try.',
    columns: [
      { title: 'Thanks', subtitle: 'A tip of the hat' },
      { title: 'Wins', subtitle: 'What we are proud of' },
      { title: 'Ideas', subtitle: 'To try' },
    ],
  },
  halloween: {
    name: 'Halloween crypt',
    description: 'Pumpkins, ghosts, cobwebs, potions and candy.',
    columns: [
      { title: 'Pumpkins', subtitle: 'What went well' },
      { title: 'Ghosts', subtitle: 'What haunts us' },
      { title: 'Cobwebs', subtitle: 'What blocks us' },
      { title: 'Magic potions', subtitle: 'Ideas to try' },
      { title: 'Trick or treat', subtitle: 'Thanks' },
    ],
  },
  noel: {
    name: "Santa's workshop",
    description: 'Gifts received, coal, wish list, thanks to the elves.',
    columns: [
      { title: 'Gifts received', subtitle: 'What made us happy' },
      { title: 'Lumps of coal', subtitle: 'What went wrong' },
      { title: 'Wish list', subtitle: 'What we would like' },
      { title: 'Thanks, elves', subtitle: 'Thanks' },
    ],
  },
  pipeline: {
    name: 'CI pipeline',
    description: 'Green build, red tests, hotfix, release: for tech teams.',
    columns: [
      { title: 'Build OK', subtitle: 'What turns green' },
      { title: 'Red tests', subtitle: 'What breaks' },
      { title: 'Hotfix', subtitle: 'To fix fast' },
      { title: 'Release', subtitle: 'To ship next' },
    ],
  },
  sakura: {
    name: 'Spring garden',
    description: 'Flowers, roots, weeds and seeds: a gentler format.',
    columns: [
      { title: 'Flowers', subtitle: 'What blooms' },
      { title: 'Roots', subtitle: 'Our solid foundations' },
      { title: 'Weeds', subtitle: 'To pull out' },
      { title: 'Seeds', subtitle: 'To plant' },
    ],
  },
  galactic: {
    name: 'Galactic mission',
    description: 'Course, damage, star chart and crew: a retro in zero gravity.',
    columns: [
      { title: 'Course held', subtitle: 'What moved us forward' },
      { title: 'Damage', subtitle: 'What broke down' },
      { title: 'Star chart', subtitle: 'Ideas to explore' },
      { title: 'Crew', subtitle: 'Thanks' },
    ],
  },
  buccaneer: {
    name: 'Treasure hunt',
    description: 'Wind in the sails, reefs, treasure map and crew: set course for the next island.',
    columns: [
      { title: 'Wind in the sails', subtitle: 'What carries us' },
      { title: 'Reefs', subtitle: 'What slows us down' },
      { title: 'Treasure map', subtitle: 'Ideas to try' },
      { title: 'Loot to share', subtitle: 'Thanks' },
    ],
  },
  spellbook: {
    name: 'Spellbook',
    description: 'Spells that worked, curses, formulas to invent and allies: a studious retro.',
    columns: [
      { title: 'Spells that worked', subtitle: 'What went well' },
      { title: 'Curses', subtitle: 'What went wrong' },
      { title: 'Formulas to invent', subtitle: 'Ideas to try' },
      { title: 'Allies', subtitle: 'Thanks' },
    ],
  },
  nightrace: {
    name: 'Night race',
    description: 'Acceleration, braking, ideal line and pit stop: a retro that moves fast.',
    columns: [
      { title: 'Acceleration', subtitle: 'What saved us time' },
      { title: 'Braking', subtitle: 'What slowed us down' },
      { title: 'Ideal line', subtitle: 'Ideas to try' },
      { title: 'Pit stop', subtitle: 'Thanks' },
    ],
  },
  critters: {
    name: 'Field notebook',
    description: 'Encounters, traps, discoveries and the gang: a cheerful retro.',
    columns: [
      { title: 'Good encounters', subtitle: 'What made us happy' },
      { title: 'Tall grass', subtitle: 'What caught us out' },
      { title: 'Discoveries', subtitle: 'Ideas to try' },
      { title: 'The gang', subtitle: 'Thanks' },
    ],
  },
  studiolamp: {
    name: 'Storyboard review',
    description: 'Scenes that worked, cuts, next sequences and credits: a creative retro.',
    columns: [
      { title: 'Scenes that worked', subtitle: 'What we keep' },
      { title: 'Cuts', subtitle: 'What we drop' },
      { title: 'Next sequences', subtitle: 'Ideas to shoot' },
      { title: 'Credits', subtitle: 'Thanks' },
    ],
  },
  kingdoms: {
    name: 'Royal council',
    description: 'Victories, sieges, decrees and knights: a team retro.',
    columns: [
      { title: 'Victories', subtitle: 'What we are proud of' },
      { title: 'Sieges', subtitle: 'What blocks us' },
      { title: 'Decrees', subtitle: 'Decisions to make' },
      { title: 'Knights', subtitle: 'Thanks' },
    ],
  },
  neoncity: {
    name: 'Night city',
    description: 'Bright signs, dark alleys, missions and allies: a retro with style.',
    columns: [
      { title: 'Lit signs', subtitle: 'What shines' },
      { title: 'Dark alleys', subtitle: 'What worries us' },
      { title: 'Missions', subtitle: 'Actions to launch' },
      { title: 'Allies', subtitle: 'Thanks' },
    ],
  },
  'backlog-refinement': {
    name: 'Backlog refinement',
    description: 'Tickets as notes, a phase to estimate them with cards, an export ready for Jira.',
    columns: [{ title: 'Tickets', subtitle: 'The tickets to estimate' }],
  },
}
