import { TEMPLATES_EN } from './templates.en'
import type { PhaseKindName } from '../shared/commands'
export type Goal = 'celebrate' | 'fix' | 'ideas' | 'learn' | 'conflict' | 'quick'

export interface TemplateColumn {
  title: string
  subtitle: string
  icon: string
  /** false: celebration or keep column, not meant to be voted (change column-voting-scope). Default: votable. */
  votable?: false
}

export interface RetroTemplate {
  id: string
  name: string
  description: string
  /** What this format is good at. */
  goals: Goal[]
  /** Team mood range (1 low, 5 high) where the format works best. */
  mood: [number, number]
  /** Reasonable duration range in minutes. */
  minutes: [number, number]
  /** Theme this format was designed for (gets a seasonal bonus). */
  themeId?: string
  columns: TemplateColumn[]
  /** The agenda a board made from this format starts with, when the format has its own (minutes per phase); absent: the preset of the time chosen. */
  agenda?: readonly { kind: PhaseKindName; minutes: number }[]
}

export const TEMPLATES: readonly RetroTemplate[] = [
  {
    id: 'start-stop-continue',
    name: 'Start / Stop / Continue',
    description: "Le classique: ce qu'on lance, ce qu'on arrête, ce qu'on garde.",
    goals: ['fix', 'ideas', 'quick'],
    mood: [2, 5],
    minutes: [15, 45],
    columns: [
      { title: 'Start', subtitle: 'À commencer', icon: 'play' },
      { title: 'Stop', subtitle: 'À arrêter', icon: 'octagon-x' },
      { title: 'Continue', subtitle: 'À garder', icon: 'refresh-cw', votable: false },
    ],
  },
  {
    id: 'went-well',
    name: 'Bien / À améliorer',
    description: "Le format sobre pour un point d'équipe: ce qui a marché, ce qui peut mieux faire, les questions.",
    goals: ['fix', 'quick', 'learn'],
    mood: [2, 5],
    minutes: [15, 45],
    columns: [
      { title: 'Ce qui a bien marché', subtitle: 'À conserver', icon: 'thumbs-up', votable: false },
      { title: 'À améliorer', subtitle: 'Ce qui peut mieux faire', icon: 'wrench' },
      { title: 'Questions', subtitle: "Ce qu'on veut éclaircir", icon: 'circle-question-mark' },
    ],
  },
  {
    id: 'daki',
    name: 'DAKI',
    description: 'Drop, Add, Keep, Improve: un cadre décisionnel pour arbitrer vite.',
    goals: ['ideas', 'fix', 'quick'],
    mood: [2, 5],
    minutes: [20, 45],
    columns: [
      { title: 'Drop', subtitle: 'On abandonne', icon: 'octagon-x' },
      { title: 'Add', subtitle: 'On ajoute', icon: 'plus' },
      { title: 'Keep', subtitle: 'On garde', icon: 'shield-check', votable: false },
      { title: 'Improve', subtitle: 'On améliore', icon: 'refresh-cw' },
    ],
  },
  {
    id: 'mad-sad-glad',
    name: 'Mad / Sad / Glad',
    description: "Met des mots sur les émotions de l'équipe, utile après un sprint tendu.",
    goals: ['conflict', 'celebrate'],
    mood: [1, 3],
    minutes: [30, 60],
    columns: [
      { title: 'Mad', subtitle: 'Ce qui énerve', icon: 'angry' },
      { title: 'Sad', subtitle: 'Ce qui déçoit', icon: 'frown' },
      { title: 'Glad', subtitle: 'Ce qui rend heureux', icon: 'smile', votable: false },
    ],
  },
  {
    id: '4ls',
    name: 'The 4 Ls',
    description: "Liked, Learned, Lacked, Longed for: un bilan équilibré avec une part d'apprentissage.",
    goals: ['learn', 'celebrate'],
    mood: [3, 5],
    minutes: [30, 60],
    columns: [
      { title: 'Liked', subtitle: "Ce qu'on a aimé", icon: 'heart', votable: false },
      { title: 'Learned', subtitle: "Ce qu'on a appris", icon: 'graduation-cap', votable: false },
      { title: 'Lacked', subtitle: 'Ce qui a manqué', icon: 'hourglass' },
      { title: 'Longed for', subtitle: 'Ce dont on rêve', icon: 'telescope' },
    ],
  },
  {
    id: 'sailboat',
    name: 'Voilier',
    description: "Le vent pousse, les ancres freinent, les rochers menacent, l'île est l'objectif.",
    goals: ['ideas', 'fix', 'learn'],
    mood: [2, 5],
    minutes: [30, 60],
    columns: [
      { title: 'Vent', subtitle: 'Ce qui nous fait avancer', icon: 'wind', votable: false },
      { title: 'Ancres', subtitle: 'Ce qui nous freine', icon: 'anchor' },
      { title: 'Rochers', subtitle: 'Les risques devant nous', icon: 'mountain' },
      { title: 'Île', subtitle: 'Notre objectif', icon: 'tree-palm' },
    ],
  },
  {
    id: 'weather',
    name: 'Météo',
    description: "Ciel dégagé, air chaud, sacs de sable, tempête: un tour d'horizon imagé.",
    goals: ['fix', 'celebrate', 'quick'],
    mood: [2, 5],
    minutes: [20, 45],
    columns: [
      { title: 'Ciel dégagé', subtitle: 'Ce qui va bien', icon: 'sun', votable: false },
      { title: 'Air chaud', subtitle: 'Ce qui monte, ce qui nous porte', icon: 'cloud-sun', votable: false },
      { title: 'Sacs de sable', subtitle: 'Ce qui nous alourdit', icon: 'cloud-rain' },
      { title: 'Tempête', subtitle: 'Les risques à venir', icon: 'cloud-lightning' },
    ],
  },
  {
    id: 'starfish',
    name: 'Étoile de mer',
    description: "Cinq niveaux d'intensité: plus fin que Start/Stop/Continue.",
    goals: ['fix', 'ideas'],
    mood: [2, 4],
    minutes: [30, 60],
    columns: [
      { title: 'Keep', subtitle: 'On garde', icon: 'shield-check', votable: false },
      { title: 'Less', subtitle: 'Moins de', icon: 'minus' },
      { title: 'More', subtitle: 'Plus de', icon: 'plus' },
      { title: 'Start', subtitle: 'On commence', icon: 'play' },
      { title: 'Stop', subtitle: 'On arrête', icon: 'octagon-x' },
    ],
  },
  {
    id: 'kudos-lab',
    name: 'Kudos & idées',
    description: 'Court et positif: remerciements, réussites, idées à tester.',
    goals: ['celebrate', 'ideas', 'quick'],
    mood: [3, 5],
    minutes: [15, 30],
    columns: [
      { title: 'Merci', subtitle: 'Un coup de chapeau', icon: 'hand-heart', votable: false },
      { title: 'Réussites', subtitle: 'Ce dont on est fier', icon: 'trophy', votable: false },
      { title: 'Idées', subtitle: 'À tester', icon: 'lightbulb' },
    ],
  },
  {
    id: 'halloween',
    name: "Crypte d'Halloween",
    description: "Citrouilles, fantômes, toiles d'araignée, potions et bonbons.",
    goals: ['celebrate', 'fix', 'ideas'],
    mood: [2, 5],
    minutes: [30, 60],
    themeId: 'halloween',
    columns: [
      { title: 'Citrouilles', subtitle: 'Ce qui a bien marché', icon: 'sparkles', votable: false },
      { title: 'Fantômes', subtitle: 'Ce qui nous hante', icon: 'ghost' },
      { title: "Toiles d'araignée", subtitle: 'Ce qui nous bloque', icon: 'bug' },
      { title: 'Potions magiques', subtitle: 'Idées à tester', icon: 'lightbulb' },
      { title: 'Bonbons ou sort', subtitle: 'Remerciements', icon: 'candy', votable: false },
    ],
  },
  {
    id: 'noel',
    name: 'Atelier du Père Noël',
    description: 'Cadeaux reçus, charbon, liste au Père Noël, merci aux lutins.',
    goals: ['celebrate', 'ideas', 'fix'],
    mood: [2, 5],
    minutes: [30, 60],
    themeId: 'noel',
    columns: [
      { title: 'Cadeaux reçus', subtitle: 'Ce qui nous a fait plaisir', icon: 'gift', votable: false },
      { title: 'Morceaux de charbon', subtitle: "Ce qui s'est mal passé", icon: 'flame' },
      { title: 'Liste au Père Noël', subtitle: "Ce qu'on voudrait", icon: 'star' },
      { title: 'Merci les lutins', subtitle: 'Remerciements', icon: 'candy-cane', votable: false },
    ],
  },
  {
    id: 'pipeline',
    name: 'Pipeline CI',
    description: 'Build vert, tests rouges, hotfix, release: pour équipes tech.',
    goals: ['fix', 'learn', 'quick'],
    mood: [2, 5],
    minutes: [20, 45],
    themeId: 'cyber',
    columns: [
      { title: 'Build OK', subtitle: 'Ce qui passe au vert', icon: 'shield-check', votable: false },
      { title: 'Tests rouges', subtitle: 'Ce qui casse', icon: 'bug' },
      { title: 'Hotfix', subtitle: 'À corriger vite', icon: 'wrench' },
      { title: 'Release', subtitle: 'À livrer ensuite', icon: 'rocket' },
    ],
  },
  {
    id: 'sakura',
    name: 'Jardin de printemps',
    description: 'Fleurs, racines, mauvaises herbes et graines: un format plus doux.',
    goals: ['learn', 'ideas', 'celebrate'],
    mood: [1, 4],
    minutes: [30, 60],
    themeId: 'sakura',
    columns: [
      { title: 'Fleurs', subtitle: 'Ce qui éclot', icon: 'flower-2', votable: false },
      { title: 'Racines', subtitle: 'Nos bases solides', icon: 'leaf', votable: false },
      { title: 'Mauvaises herbes', subtitle: 'À arracher', icon: 'sprout' },
      { title: 'Graines', subtitle: 'À planter', icon: 'cherry' },
    ],
  },
  {
    id: 'galactic',
    name: 'Mission galactique',
    description: 'Cap, avaries, carte stellaire et équipage: pour une rétro en apesanteur.',
    goals: ['learn', 'ideas', 'celebrate'],
    mood: [2, 5],
    minutes: [30, 60],
    themeId: 'galactic',
    columns: [
      { title: 'Cap tenu', subtitle: 'Ce qui nous a fait avancer', icon: 'rocket', votable: false },
      { title: 'Avaries', subtitle: 'Ce qui est tombé en panne', icon: 'wrench' },
      { title: 'Carte stellaire', subtitle: 'Les idées à explorer', icon: 'telescope' },
      { title: 'Équipage', subtitle: 'Remerciements', icon: 'star', votable: false },
    ],
  },
  {
    id: 'buccaneer',
    name: 'Chasse au trésor',
    description: 'Vent dans les voiles, récifs, carte au trésor et équipage: cap sur la prochaine île.',
    goals: ['celebrate', 'ideas', 'fix'],
    mood: [2, 5],
    minutes: [30, 60],
    themeId: 'buccaneer',
    columns: [
      { title: 'Vent dans les voiles', subtitle: 'Ce qui nous porte', icon: 'sailboat', votable: false },
      { title: 'Récifs', subtitle: 'Ce qui nous freine', icon: 'anchor' },
      { title: 'Carte au trésor', subtitle: 'Les idées à tenter', icon: 'compass' },
      { title: 'Butin à partager', subtitle: 'Remerciements', icon: 'gem', votable: false },
    ],
  },
  {
    id: 'spellbook',
    name: 'Grimoire',
    description: 'Sortilèges réussis, maléfices, formules à inventer et alliés: pour une rétro studieuse.',
    goals: ['learn', 'ideas', 'celebrate'],
    mood: [3, 5],
    minutes: [30, 60],
    themeId: 'spellbook',
    columns: [
      { title: 'Sortilèges réussis', subtitle: 'Ce qui a fonctionné', icon: 'sparkles', votable: false },
      { title: 'Maléfices', subtitle: 'Ce qui a mal tourné', icon: 'bug' },
      { title: 'Formules à inventer', subtitle: 'Les idées à essayer', icon: 'lightbulb' },
      { title: 'Alliés', subtitle: 'Remerciements', icon: 'hand-heart', votable: false },
    ],
  },
  {
    id: 'nightrace',
    name: 'Course de nuit',
    description: 'Accélérations, freinages, trajectoire idéale et stand: pour une rétro qui va vite.',
    goals: ['fix', 'ideas', 'celebrate'],
    mood: [2, 5],
    minutes: [20, 45],
    themeId: 'nightrace',
    columns: [
      { title: 'Accélérations', subtitle: 'Ce qui nous a fait gagner du temps', icon: 'zap', votable: false },
      { title: 'Freinages', subtitle: 'Ce qui nous a ralentis', icon: 'octagon-x' },
      { title: 'Trajectoire idéale', subtitle: 'Les idées à tenter', icon: 'flag' },
      { title: 'Stand', subtitle: 'Remerciements', icon: 'wrench', votable: false },
    ],
  },
  {
    id: 'critters',
    name: 'Carnet de terrain',
    description: 'Rencontres, pièges, trouvailles et équipe: pour une rétro de bonne humeur.',
    goals: ['celebrate', 'ideas', 'learn'],
    mood: [3, 5],
    minutes: [30, 60],
    themeId: 'critters',
    columns: [
      { title: 'Belles rencontres', subtitle: 'Ce qui nous a fait plaisir', icon: 'smile', votable: false },
      { title: 'Hautes herbes', subtitle: 'Ce qui nous a piégés', icon: 'leaf' },
      { title: 'Trouvailles', subtitle: 'Les idées à tenter', icon: 'compass' },
      { title: 'La bande', subtitle: 'Remerciements', icon: 'heart', votable: false },
    ],
  },
  {
    id: 'studiolamp',
    name: 'Storyboard',
    description: 'Scènes réussies, coupes au montage, prochaines séquences et générique: pour une rétro créative.',
    goals: ['ideas', 'learn', 'celebrate'],
    mood: [3, 5],
    minutes: [30, 60],
    themeId: 'studiolamp',
    columns: [
      { title: 'Scènes réussies', subtitle: "Ce qu'on garde", icon: 'star', votable: false },
      { title: 'Coupes au montage', subtitle: "Ce qu'on retire", icon: 'minus' },
      { title: 'Prochaines séquences', subtitle: 'Les idées à tourner', icon: 'lightbulb' },
      { title: 'Générique', subtitle: 'Remerciements', icon: 'trophy', votable: false },
    ],
  },
  {
    id: 'kingdoms',
    name: 'Conseil du royaume',
    description: "Victoires, sièges, décrets et chevaliers: pour une rétro d'équipe.",
    goals: ['fix', 'ideas', 'celebrate'],
    mood: [2, 5],
    minutes: [30, 60],
    themeId: 'kingdoms',
    columns: [
      { title: 'Victoires', subtitle: 'Ce dont on est fiers', icon: 'crown', votable: false },
      { title: 'Sièges', subtitle: 'Ce qui nous bloque', icon: 'swords' },
      { title: 'Décrets', subtitle: 'Les décisions à prendre', icon: 'flag' },
      { title: 'Chevaliers', subtitle: 'Remerciements', icon: 'medal', votable: false },
    ],
  },
  {
    id: 'neoncity',
    name: 'Ville nocturne',
    description: 'Coups de cœur, ruelles sombres, missions et alliés: pour une rétro qui a du style.',
    goals: ['ideas', 'fix', 'celebrate'],
    mood: [2, 5],
    minutes: [20, 45],
    themeId: 'neoncity',
    columns: [
      { title: 'Enseignes allumées', subtitle: 'Ce qui brille', icon: 'zap', votable: false },
      { title: 'Ruelles sombres', subtitle: 'Ce qui nous inquiète', icon: 'cloud-rain' },
      { title: 'Missions', subtitle: 'Les actions à lancer', icon: 'target' },
      { title: 'Alliés', subtitle: 'Remerciements', icon: 'hand-heart', votable: false },
    ],
  },
  {
    id: 'backlog-refinement',
    name: 'Affinage du backlog',
    description: 'Des tickets en notes, une phase pour les estimer à la carte, un export prêt pour Jira.',
    goals: [],
    mood: [2, 5],
    minutes: [30, 60],
    columns: [{ title: 'Tickets', subtitle: 'Les tickets à estimer', icon: 'target' }],
    agenda: [
      { kind: 'write', minutes: 10 },
      { kind: 'estimate', minutes: 40 },
      { kind: 'close', minutes: 5 },
    ],
  },
]

export function getTemplate(id: string): RetroTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id)
}

export type TemplateLocale = 'fr' | 'en'

/** Returns the template with its texts in the requested language. French is the source language. */
export function localizeTemplate(tpl: RetroTemplate, locale: TemplateLocale | undefined): RetroTemplate {
  if (locale !== 'en') return tpl
  const en = TEMPLATES_EN[tpl.id]
  if (!en) return tpl
  return {
    ...tpl,
    name: en.name,
    description: en.description,
    columns: tpl.columns.map((c, i) => ({
      ...c,
      title: en.columns[i]?.title ?? c.title,
      subtitle: en.columns[i]?.subtitle ?? c.subtitle,
    })),
  }
}
