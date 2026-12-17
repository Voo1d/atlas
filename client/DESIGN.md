# ATLAS design system: night, photo first

Written from the built UI (src/index.css, src/components.tsx). Chosen direction: immersive, dark, photography leads and the interface recedes.

## Idea
The places are the interface. Photos run edge to edge in rounded frames with a neutral scrim, names sit on the photo, and the chrome around them is quiet near-black. One golden-hour accent appears only where it means something: ratings, the saved state, focus, our structure in charts.

## Colour
| Token | Value | Use |
|---|---|---|
| bg | #0a0b0a | page |
| surface | #131513 | panels, inputs, chips |
| raised | #1c1f1c | buttons, active nav, wells |
| hover | #252925 | hover step |
| line / line-2 | white 9% / 16% | hairlines, hover hairlines |
| fg / fg-2 / fg-3 | #f1f2ec / #aab0a5 / #80867d | primary, secondary, muted text |
| sun | #f2b45e | rating stars, saved state, focus ring, our structure in charts |
| heart | #ff5c50 | liked state only |
| ok / warn / bad | #74d197 / #f2b45e / #ff7466 | status, validation |

Primary action is off-white with dark text, never a coloured button.

## Type
- Bricolage Grotesque (variable) for display: hero and page titles at 48–72px, weight 600, tracking -0.03em.
- Onest (variable) for the interface, 15px body.
- Martian Mono at 87.5% width for figures and meta: timings, counts, coordinates, ids.
All self-hosted from public/fonts. Sentence case everywhere.

## Shape and spacing
Radii: photo heroes 28, cards and panels 20, wells 14, inputs 12, thumbnails 12–16; buttons, chips, segmented controls and the search field are pills. Spacing on a 4px grid; sections 40–56 apart.

## Components
- **Top bar**: 64px, translucent near-black with blur so photos pass beneath; mark and wordmark, pill nav with a raised active item, search, avatar initials.
- **Hero**: the most-liked place full bleed with a side scrim, display headline, one-line truth from the data, large search.
- **Photo card (DestCard)**: 4:5 photo, bottom scrim, name and country on the photo, rating in sun, like and save as round buttons top right (white heart pill when liked, sun pill when saved).
- **Filter bar**: sticky under the top bar; country, sort, rating selects as pills, Photos/Map segmented control, horizontally scrolling tag chips.
- **Detail**: full-bleed photo hero with back button, location, display title, rating and thumbnail switcher; body on the left, map and nearby list in a sticky sidebar.
- **Top 10**: number one as a large photo with a giant rank numeral, the rest as compact rows with display numerals.
- **Map**: OpenStreetMap tiles darkened with a CSS filter, off-white markers, sun for the highlighted place.
- **Icons**: authored SVG set in src/icons.tsx, 24px grid, 1.5 stroke.

## Motion
One curve, cubic-bezier(0.22, 1, 0.36, 1). Hover 150ms colour or brightness change, press scales to 0.97. Heroes fade in over 700ms, cards rise 10px with a 45ms stagger. No hover scaling, no looping motion except loading skeletons. Everything off under prefers-reduced-motion.

## Rules
- Richness lives in the photos; the chrome stays neutral.
- Sun only for rating, saved, focus and the measured structure in charts; heart red only for liked.
- No gradients other than neutral scrims over photos for legibility.
- Status always pairs colour with a word.
