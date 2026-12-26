# Casa de Palabras: Class Room handoff

The Class Room work was done in a cloud session. Move it into the Casa app folder inside `secondbrain`.

## Files
- `index.html`: the full Casa de Palabras page, the same as live version `1798298296-33b7`. It adds:
  - a 🏫 Class Room tab in the bottom tab bar
  - a 🏫 Class Room button to the left of the date on the home screen
  - `viewClass()`, which embeds `classroom.html` in an iframe
  - per-member class: m1 (June/재준) → `#only-6` (Year 7), m2 (Jaea) → `#only-2` (Year 3), everyone else (Yuna) → `#a-top` (adult, all tabs)
- `classroom.html`: the Day 1 worksheet (2026-12-26, Unit 9–10, two 40-minute periods, 5 words a day, British English). Tabs: Year 3, Year 7, 성인. Answers are saved in localStorage, separately for each member.

Every other Casa file (images in `fc/`, `jaea/`, sounds) is unchanged. They are still served from the live artifact.

## Live links
- Casa de Palabras: https://claude.ai/artifact/RvcdyS3esKN7CngL7w1uif
- Standalone worksheet: https://claude.ai/artifact/UrHai6rgLMvT2n42Z2qQaG

## Steps
1. Copy `index.html` and `classroom.html` into the Casa app folder. Before replacing the local `index.html`, compare it with this one and keep any local changes made after version `1796658321-b0e2`.
2. Republish Casa from there with both files.
3. Future daily worksheets: add each one to `classroom.html`, for example as a day picker, or as `classroom-day2.html` with a link.
