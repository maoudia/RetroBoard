/** "Save to my team's decks" (change poker-deck-studio, S8): the deck goes to the current team's space on this device and nowhere else. */
import { type DeckLook, saveDeck } from '@retroboard/application'
import { pt } from '~/poker/strings'

export function saveDeckToTeam(deck: { cards: string[]; look: DeckLook; name: string }): void {
  const team = useTeamStore()
  const id = team.ensureTeam().id
  const at = Date.now()
  const saved = {
    id: `d${at.toString(36)}`,
    name: deck.name || pt('poker.builder.namePlaceholder'),
    look: deck.look,
    cards: deck.cards,
    at,
  }
  team.update((w) => saveDeck(w, id, saved) ?? w)
  useToasts().push(pt('poker.builder.saved'))
}
