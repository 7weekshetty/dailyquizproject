# Design system

One stylesheet, `src/app/globals.css`. All colours and font families are tokens on `:root`; components must use tokens, never raw colour values.

There is **one colour theme** (the earlier light/dark modes and the toggle were removed on 2026-11-22): the former dark-mode theme (deep-blue gradient page, navy surfaces, white text) with **yellow `#FFF500` as the emphasis colour** (taken from the former light mode) in place of light blue. Headings are white, with yellow reserved for small touches.

## Typography
| Role | Family | Weights |
|---|---|---|
| Display: headlines, page titles, section headings, stats, scores, timer, brand name | **Poppins** (`--font-display`) | h1 800, h2 700, h3 600; numbers 800 to 900 |
| Body and interface: paragraphs, navigation, buttons, forms, **quiz questions and answer options** | **Inter** (`--font-body`, variable) | 400 body, 500 navigation, 600 buttons and labels, 700 small supporting headings |

Body defaults: 16px, weight 400, white (`--text`), line height 1.68 (`--lh-body`). Quiz question prompts use `.question-prompt` (Inter 400, white) even though they are `h2` elements. Poppins is never used for paragraphs or long reading content. Fonts are loaded with `next/font/google` in `src/app/layout.tsx`.

## Colour tokens
| Token | Value | Use |
|---|---|---|
| `--page-bg` | `linear-gradient(115deg, #0B3262 0%, #08244A 28%, #051A35 62%, #000204 100%)` | Page background (fixed) |
| `--surface`, `--panel-bg` | `rgb(2 12 28 / 0.72)` | Cards, panels, tables (deep navy, translucent) |
| `--surface-2` | `rgb(255 255 255 / 0.07)` | Hover and subtle fills |
| `--surface-solid` | `#07203F` | Dialogs and the skip link (must be opaque) |
| `--sidebar-bg` | `linear-gradient(180deg, #020A18, #000204)` | Sidebar |
| `--text`, `--text-muted` | `#FFFFFF`, `#c9d3e3` | Body and secondary text |
| `--accent`, `--link` | `#FFF500` | **Emphasis**: links, key figures, active states, the highlighted keyword `.hl`, the short bar under page titles, focus ring |
| `--heading` | `#FFFFFF` | Headings (white Poppins; yellow headings everywhere were too much) |
| `--primary`, `--primary-hover` | `#FFF500`, `#E8DC00` | Fills behind near-black text (`--primary-contrast #000204`): primary buttons such as "Create a free account", active tabs, selected answers, answered-question markers, the hero button |
| `--border` | `rgb(255 255 255 / 0.16)` | Dividers and outlines |

Brand reference tokens (`--brand-*`) are kept for the fundabuoy palette: electric `#1876EF`, royal `#104D9C`, deep `#0B3262`, midnight `#08244A`, navy `#051A35`, black `#000204`, yellow `#FFF500`, white, grey `#D9D9D9`. Wordmark: funda `#A5AFBF`, buoy `#2565B7` (component `src/components/ui/Brand.tsx`), beside a white "DailyQuiz" name.

Yellow guidance: it is the only warm colour and the emphasis colour. It is used for primary actions (buttons, active tabs, selected answers) and for small touches (key figures, links, a short bar under page titles, one highlighted keyword in a headline), not for whole headings or large areas. The hero card and avatar stay blue. If yellow ever feels too vibrant again, soften `--accent`, `--link`, `--accent-soft`, `--accent-line` and `--focus` together (earlier softened trials were `#FFE07A` and `#FFEA70`).

Rank medals keep gold, silver and bronze (semantic podium colours). Status colours: success `#5fd38c`, warning `#f0c36a`, danger `#ff8a80` (dark text `#2a0a08` on the danger button).

## Contrast (WCAG 2.2 AA needs 4.5:1 for normal text)
| Pair | Ratio |
|---|---|
| Yellow `#FFF500` on the lightest page stop `#0B3262` | 11.6 |
| Yellow on `#051A35` | 14+ |
| White on `#0B3262` | 12.8 |
| Muted `#c9d3e3` on `#0B3262` | 8.5 |
| Near-black `#000204` on yellow button `#FFF500` | 18.1 |
| White on hero gradient start `#104D9C` | 8.2 |
| Dark text `#2a0a08` on danger button `#ff8a80` | 8.0 |
| Wordmark "buoy" `#2565B7` on `#051A35` | 3.0 (logo colour fixed by the brand brief; logos are exempt) |

Rules: use `--primary-contrast` (near-black) for text on `--primary`; never put white text on yellow or yellow text on yellow (links styled as buttons keep their own text colour; hover colour only applies to plain links); re-run the contrast check whenever a token changes.

## Motion
Short fades and lifts via `--ease`; disabled under `prefers-reduced-motion`. The timer pulses only in the last 10 seconds.

## Layout
App shell with sidebar (learner and admin), stat cards, panels, tables inside a scroll wrapper, mobile sticky action bar in the quiz. Touch targets are at least 44px.
