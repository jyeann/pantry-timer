# Change 1 look: design page (dark run, not approved)

Gate status: design-approved is skipped in this dark run. Nothing here is approved by the owner.

## The three looks

1. [Masking tape](look-1-masking-tape.html). Idea: every item wears the strip of masking tape someone in the house wrote the date on, the way people label jars and leftover tubs. Bold choice: the time-left phrase ("expires today", "2 days left") is written large on a slightly crooked tape strip above each item name. Everything else is a quiet, cool grey page with plain sans text.
2. [Till receipt](look-2-till-receipt.html). Idea: the list is the shop receipt stuck to the fridge, kept up to date by everyone. Bold choice: the whole list sits on one torn paper strip in a typewriter face, with a dotted leader from each name to its time left. "Expired" looks like a red rubber stamp, and it always carries the word.
3. [Pantry shelves](look-3-pantry-shelves.html). Idea: the list is a cupboard, with what needs eating on the front shelf. Bold choice: thick oak shelf boards under two groups, "Front shelf: eat these first" and "Back shelf: later". The order is still soonest first.

## Chosen look and why

Masking tape. It is the only look where the bold element is the information people came for: the time left is what you see first on every row, and it is written the way a household actually labels food. It works for several people: tape plus "Added by Sam" reads like a housemate's note. It keeps the base list structure, so the tested rules, focus order and acceptance checks do not change. The receipt is the most distinctive, but its typewriter body is harder to read across 26 rows and the leaders break at 320 px. The shelves add a grouping the spec does not define (see below).

## Key screens

- Household list at 375 px, with Expired and Eat first rows, a long name, literal markup, Added by, the 26 of 30 counter, the Undo toast and the sync line: [look 1, list](look-1-masking-tape.html#s-app)
- Landing and pricing, Free and Household: [look 1, landing](look-1-masking-tape.html#s-landing)
- Sign up, showing the password-too-short error: [look 1, sign up](look-1-masking-tape.html#s-signup)
- Tokens for the builder: [tokens.md](tokens.md)

## What I am unsure about

- The tape is rotated about one degree. That is a small motion-free tilt, but at 200% zoom it might look careless; the builder can set it to zero without losing the idea.
- The rounded tape typeface depends on the device: ui-rounded on Apple, Arial Rounded or Trebuchet elsewhere. It will look a little different on Windows and Android.
- The warning strip "4 left on Free" uses a pale yellow that is close to the tape colour. It is told apart by its left bar and its position, but the owner may want it to look less similar.
- The mocks show 4 of 26 rows and one state per screen; the other states in ux.md (loading, server down, edit mode, limit reached) are not drawn.
- Shelves (look 3) would need a spec decision on how groups follow each viewer's Eat first window, so I did not choose it.
