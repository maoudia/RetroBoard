RetroBoard is a real-time retrospective with no account: one link, and the team is on the board. This guide follows a retro from creating the board to exporting it.

The screenshots come from the application itself, on a demo board with invented names and ideas. The buttons at the top of each page switch the language and the light or dark variant.

**Everything stays private.** The board is end-to-end encrypted: the key is in the link after the `#` and never reaches our servers. Nothing is stored on a server, the board lives in the participants' browsers.

**Post-quantum encryption.** New boards use 256-bit keys, and when a board link is handed to someone (join by code, move to a fresh link) or a vote is sealed, a hybrid key exchange protects it: X25519 together with ML-KEM-1024, so a recording made today cannot be opened by a future quantum computer. On a board made since this release, who wrote each note is signed with a classical and a post-quantum algorithm together; poker rooms stay classical for now. The shield on a board made since this release says "Post-quantum encrypted"; boards made before it keep working and keep their earlier keys. The security page lists exactly what is covered.
