# Design System
## Direction
Professional Indian esports: light base, navy feature sections, purple accent, little neon.

## Colours
| Token | Value | Use |
|---|---|---|
| --primary | #6255DC | Buttons, links |
| --primary-dark | #493BBD | Hover |
| --navy | #10172C | Dark sections, footer |
| --muted | #69748A | Secondary text |
| --surface | #F7F8FC | Section background |
| --border | #E9EBF2 | Borders |
| --gold | #C99A2E | Achievements only |

## Type
Outfit for headings, DM Sans for body. Body at least 14px, labels at least 12px (the current CSS uses 7-11px, which should be raised).

## Layout
Max width 1160px. Spacing on a 4px scale. Radius 9px buttons, 13px cards. Breakpoints 950, 760, 480px.

## Components
Button (primary, outline, light), card, form field, table, badge (Pending, Approved, Rejected, Disputed), ad slot, empty, loading and error states.

## Accessibility
- Contrast at least 4.5:1 for normal text. Use a darker gradient on light backgrounds.
- Visible focus ring, keyboard access, form labels.
- Status shown with text, not colour alone.
- Respect reduced motion.

## Content
Label ads "Advertisement" or "Sponsored". Mark previews as previews. Never show invented numbers.
