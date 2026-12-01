# Pantry Timer: design for approval

All screens show the one Pantry Timer page with the same four items: Bread (expired 2 days ago), Milk (1 day left), Beans (3 days left) and Rice (20 days left). The sample "today" is 30 November 2026, and dates are shown in US format. Every file works offline. Each one follows your device's light or dark setting, so switch your system theme to see both. Narrow the window to about phone width to see the form stack into one column.

## Look variations

- [Look A, warm](screens/look-a-warm.html): cream paper colours, a serif typeface, rounded cards, terracotta button, soft pill badges. Feels like a kitchen notebook.
- [Look B, clean](screens/look-b-clean.html): white or near-black background, the device's own system font, thin dividers instead of cards, one blue accent. "Expired" is a red outlined tag, and "Eat first" is a grey tag.
- [Look C, bold](screens/look-c-bold.html): thick black borders, large capital headings, yellow button and "Eat first" tag, and a solid black (white in dark mode) "Expired" tag. Loud and very high contrast.

In all three looks, status is written in words ("Expired", "Eat first", and the time-left phrase). Colour only adds emphasis. Buttons and fields are at least 44 pixels tall, and every control shows a clear focus ring.

## The chosen look

I recommend **Look B, clean**. Pending your approval.

Why:
- The job is "glance and decide what to cook". Look B puts the fewest things between the person and the item names and time-left words.
- It uses the device's own font, so it loads nothing extra and looks at home on any phone (this supports the no-network rule).
- Only two status colours are used, red for Expired and the plain blue accent, so the "Expired" tag stands out without making the list look alarming.
- It has the simplest set of colours to keep above the contrast minimums in both light and dark mode.

Look A is the friendliest choice if you want the page to feel warmer. Look C is the most readable at a distance, but it shouts, which suits a warning tool more than a daily list.

## Key screens

These use Look B.

- [Empty state, first visit](screens/key-empty.html): heading, tagline, add form, the message "Nothing here yet. Add an item above with its expiry date to see what to eat first.", and the storage note.
- [Populated list with an expired item](screens/key-list.html): Bread at the top with "Expired" and "Eat first", then Milk and Beans with "Eat first", then Rice with no marker.

## What we are unsure about

- The contrast values were chosen by calculation and not yet measured with an automated checker. The build should run the axe check that ux.md already requires, in light and dark.
- The look of the native date picker differs between browsers and cannot be fully styled. It will not match the mockups exactly.
- The validation-error state, the long-name state and the "browser is not letting the page save" note are not drawn. They follow the same styles: error text sits under the field in the Expired red.
- Look B's Remove buttons are blue outlined buttons on every row. If a full list feels busy, they could be made quieter, but they must stay at least 44 pixels and keep a visible label.
- The open questions in ux.md still stand, especially whether Remove needs an undo.
