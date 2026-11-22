# Design system

One stylesheet, `src/app/globals.css`, defines tokens on `:root`. The site is dark only.

## Type
Inter as a variable font (`next/font/google`, `--font-inter`). Weight separates levels: headings (h1) 750, sub-headings (h2, h3) 600, body 400. Headings use the accent colour.

## Colour tokens
| Token | Value | Use |
|---|---|---|
| `--bg` | #1c1d20 | Greyish-black base |
| `--surface`, `--surface-2` | #26272b, #303137 | Cards, inputs, hovers |
| `--text`, `--text-muted` | #ffffff, #c4c6cc | Body and secondary text |
| `--accent` | #d4a05a | Golden brown for headings, links, emphasis (text on dark) |
| `--primary`, `--primary-hover` | #8f6120, #9a6925 | Golden-brown fills behind white text (buttons, active tabs, hero) |

## Contrast rules (WCAG 2.2 AA, 4.5:1 for normal text)
| Pair | Ratio |
|---|---|
| Accent text on `--bg` | 7.2 |
| Accent text on `--surface` | 6.4 |
| Muted text on `--surface` | 8.7 |
| White on `--primary` | 5.4 |
| White on `--primary-hover` | 4.8 |
| White on lightest button gradient stop (#946421) | 5.1 |
| White on lightest hero gradient stop (#8f6120, with 8% white overlay) | about 5.4 |
| Dark text (#2a0a08) on danger button (#ff8a80) | 8.0 |

Rules: never put white text on the light accent gold (#d4a05a); never lighten a fill that carries white text without re-checking the ratio. Re-run the check whenever a colour token changes.

## Motion
Short fades and lifts via `--ease`; everything is disabled under `prefers-reduced-motion`. The timer pulses only in the last 10 seconds.

## Layout
App shell with sidebar (learner and admin), stat cards, panels, tables inside a scroll wrapper, mobile sticky action bar in the quiz. Touch targets are at least 44px.
