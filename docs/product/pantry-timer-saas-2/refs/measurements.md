# Measurements from the lovable.dev home screenshot

Source: `lovable-home-1280.png`, supplied by the owner (Brave on a Mac, 1280 px wide, colour-managed, so values are approximate, about 2 to 3 steps per channel). The lead agent could not fetch lovable.dev itself: it answers automated requests with a Cloudflare challenge, and no attempt was made to get around it. Measured by sampling pixels.

| What | Measured | Existing token |
|---|---|---|
| Page background | #FBFAF8 | `color.surface` matches |
| Heading text (darkest pixel) | #1B1B1B | `color.text` says #030303 (differs) |
| Nav text | #2E2E2B | |
| Tagline text | #636363 | none (no muted text token) |
| Placeholder and "Build" text | #818181 (3.6 to 1 on white, fails AA as text) | none |
| "Get started" pill fill | #191918, white text, about 32 px high, fully round | none; `color.text` is the nearest |
| "Log in" pill | #FCFCFC fill, 1 px edge #C5C5C5 (top) to #D1D1D1 (side), text #1B1B1B | none |
| Prompt card | 660 x 98 px, white, no field outline | |
| Prompt card corner radius | about 26 to 28 px (the curve ends 26 px down) | `radius.md` 2.4 px and `radius.lg` 4 px are wrong |
| Prompt card shadow | soft and mostly below: at the card edge 23 percent darker than the page, 15 percent at 6 px, 10 percent at 20 px, gone by about 70 px; about 5 percent at the sides, almost none above | `shadow.card` is a tight ring only |
| Logo mark | pink, orange and purple gradient | gradient is only in the logo on this view |
| Layout | centred hero, one large heading, muted line, one big card, plain centred nav, two pills on the right | |
