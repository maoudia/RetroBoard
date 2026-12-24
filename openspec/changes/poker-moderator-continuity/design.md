# Design

- "Away" is derived on each device from presence it already has (the seat shows "Reconnecting..." today); the new part is a timer of 30 s and the sentences. No new event.
- The co-moderator path already works: any moderator can `round.start`; the lost round is by design (the key is the absent opener's), so the sentence must say that the round starts again.
- The moderator link reminder uses the share panel's existing card; the only new state is a local "reminded" flag per room, in the device vault with the other room flags.
- Storage failure: the persistence adapters already throw; the change is to surface it through the existing `persistence` store status (`usePersistenceStore`) and the existing "Save file" toast, not a new component.

Rejected: key escrow or threshold keys so any moderator could reveal an absent opener's round (changes the sealed-vote trust model, ADR-0042); an automatic handover after a timeout (a decision about who moderates that belongs to people); a server-side watchdog (no server state).
