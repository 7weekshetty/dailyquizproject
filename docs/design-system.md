# Design system

One stylesheet, `src/app/globals.css`. All colours and font families are tokens on `:root`; components must use tokens, never raw colour values. Two colour modes are switched by `<html data-theme="light|dark">`:

| Mode | Status | Look |
|---|---|---|
| **light** (default) | Implemented from the fundabuoy brand brief (2026-11-22) | Blue-to-midnight gradient page, white Inter text, yellow highlights |
| **dark** | Implemented 2026-11-22 from the owner's brief: keep the graphite background, light blue for emphasis | Graphite gradient page (`115deg, #353840 0%, #26282d 27%, #1a1b1e 65%, #08090a 100%`, same shape as light mode), cards #26272b, light-blue `#6CB2FF` for headings, links and highlights, white body text |

The mode is chosen with the toggle (sidebar, public header, auth header), saved in `localStorage` under `dq-theme`, and applied by a tiny inline script before first paint so there is no flash. First visit is always light.

## Typography (both modes)
| Role | Family | Weights |
|---|---|---|
| Display: headlines, page titles, section headings, stats, scores, timer, brand name | **Poppins** (`--font-display`) | h1 800, h2 700, h3 600; numbers 800 to 900 |
| Body and interface: paragraphs, navigation, buttons, forms, **quiz questions and answer options** | **Inter** (`--font-body`, variable) | 400 body, 500 navigation, 600 buttons and labels, 700 small supporting headings |

Body defaults: 16px, weight 400, white (`--text`), line height 1.68 (`--lh-body`). Quiz question prompts use `.question-prompt` (Inter 400, white) even though they are `h2` elements. Poppins is never used for paragraphs or long reading content. Fonts are loaded with `next/font/google` in `src/app/layout.tsx`.

**Softened yellow (light mode, 2026-11-22).** Pure `#FFF500` (hue 58, fully saturated) vibrates against the saturated blue gradient and is tiring in large areas, so the UI uses two warmer tones: `--accent #FFEA70` for highlighted text, figures and active states (12.7:1 on #08244A, 6.7:1 on #104D9C) and `--primary #FFE14D` for the main button fill with near-black text (16.0:1), hover `#F5D53A`. This is the owner-approved "soft, a little bit bright" tone, brighter than the first softening (`#FFE07A` / `#FFD23F`) but well short of pure `#FFF500`. Yellow remains the only warm colour and is kept to small areas (buttons, key figures, active states). Avoid placing yellow text directly on the bright top-left corner (about 3.5:1). To restore the exact brand yellow, set `--accent`, `--primary`, `--btn-bg` and `--hero-btn-bg` back to `#FFF500` in the light block.

Dark-mode fills (buttons, active tabs, hero, avatar) use brand blues (`#1468D4`, `#104D9C`, `#0B3262`) so white text on them stays above 4.5:1. Rank medals keep gold, silver and bronze in both modes because they are semantic podium colours, not theme accents.

## Brand tokens (fixed, same in both modes)
`--brand-electric #1876EF`, `--brand-royal #104D9C`, `--brand-deep #0B3262`, `--brand-midnight #08244A`, `--brand-navy #051A35`, `--brand-black #000204`, `--brand-yellow #FFF500` (reference only; see softened yellow below), `--brand-white #FFFFFF`, `--brand-grey #D9D9D9`. Wordmark: funda `#A5AFBF`, buoy `#2565B7` (component `src/components/ui/Brand.tsx`). The "DailyQuiz" name next to it is always white (`--text`) in both modes, never the accent colour.

## Light mode semantic tokens
Page background `linear-gradient(115deg, #1876EF 0%, #104D9C 27%, #08244A 65%, #000204 100%)`. Panels are translucent navy (`--panel-bg`) with a white 20% border. `--text` white, `--text-muted` #D9D9D9, headings white, links white (soft yellow on hover), `--accent` soft yellow for emphasis (stat figures, active states, highlighted keyword `.hl`), primary buttons yellow with near-black text. The sidebar is solid dark navy so the wordmark colours read correctly.

## Contrast (WCAG 2.2 AA needs 4.5:1 for normal text)
Light mode:
| Pair | Ratio | Note |
|---|---|---|
| Near-black on yellow button (#FFE14D) | 16.0 | |
| White on #104D9C / #0B3262 / #051A35 | 8.2 / 12.8 / 17.4 | panels, hero, sidebar |
| #D9D9D9 on #104D9C | 5.8 | muted text inside panels |
| Soft yellow (#FFEA70) on #08244A | 12.7 | |
| White directly on the brightest gradient corner (#1876EF) | **4.3** | slightly under AA; only the top-left of the page, mostly covered by the sidebar and panels. Page-level text uses white, not grey, for this reason. Re-check on small screens. |
| #D9D9D9 or soft yellow directly on #1876EF | 3.1 / 3.5 | do not place body text directly on the bright corner |
| Wordmark "buoy" #2565B7 on #051A35 | 3.0 | logo colour fixed by the brand brief (logos are exempt); keep it on dark navy |

Dark mode: light-blue `#6CB2FF` on #1c1d20 7.6 and on cards #26272b 6.7; white on button fill `#1468D4` 5.3 (lightest gradient stop `#1A6FE0` 4.8); white on hero gradient start `#104D9C` 8.2; dark text on danger button 8.0. Other light-blue options considered: `#8CC4FF` (9.2, paler), `#4FC3F7` sky cyan (8.4, greener), `#4C9AFF` (5.9, closer to the brand blue but dimmer); brand electric blue `#1876EF` itself fails as text (3.9 on the page, 3.5 on cards).

Rules: never put body text on the bright gradient corner; never put white text on yellow; use `--primary-contrast` for text on `--primary`; re-run the contrast check whenever a token changes.

## Motion
Short fades and lifts via `--ease`; disabled under `prefers-reduced-motion`. The timer pulses only in the last 10 seconds.

## Layout
App shell with sidebar (learner and admin), stat cards, panels, tables inside a scroll wrapper, mobile sticky action bar in the quiz. Touch targets are at least 44px.
