---
target: item card design
total_score: 28
max_score: 40
na_heuristics:
p0_count: 0
p1_count: 2
target_identity: "file:/Users/mugheesk/Documents/Personal/Repositories/baby-registry/src/components/ItemCard.tsx"
target_fingerprint: "sha256:d6f710b6f3f06040c2d150de46d2d113257e61b47b671f8fc6e4202c055607cb"
target_path: /Users/mugheesk/Documents/Personal/Repositories/baby-registry/src/components/ItemCard.tsx
timestamp: 2026-12-01T19-20-50Z
slug: src-components-itemcard-tsx
---

# Critique: guest gift card (src/components/ItemCard.tsx)

Method: dual-agent. Score 28/40 (Good).

Heuristics: 1=3, 2=4, 3=2 (yours card has no cancel route), 4=3 (link box, moved taken status), 5=3, 6=3 (button has no item name), 7=2, 8=2 (taken triple-states; "Still needed" everywhere), 9=3, 10=3.

Detector: ItemCard.tsx clean. 2 advisory design-system-font-size findings at your-gifts.tsx:79 and :137 (24px heading off DESIGN.md ramp). Browser overlay failed: CSP blocks WebAssembly (needs 'wasm-unsafe-eval').

Priority issues:

- [P1] Text column ~186px at 360px; title loses to button and picture. Fix: title on a full-width row below 720px (64px picture beside title, or 4:3 strip on top). /impeccable layout
- [P1] Status line flat, same weight as note; "Still needed" on 7/9 cards. Fix: drop for plain needed; partly/fund/taken as bold ink line just above the button. /impeccable typeset or distill
- [P2] Taken card triple-states and pr-[96px] squashes note. Fix: drop Taken button, postmark bottom-right, keep emoji visible. /impeccable distill
- [P2] "See an example" min-h-12 box breaks rhythm. Fix: -my-3 py-3, place after status. /impeccable layout
- [P3] Equal-height dead space; status floats. Fix: anchor status+button at bottom. /impeccable layout

Personas: Gran taps button before reading title; taken emoji invisible; 16px muted note. Casey: wall of identical buttons. Sam: alt duplicates title; button lacks item name; clamped notes. Jordan: "2 of 3" and "Give cash" unexplained.

Minor: duplicate bathtub emoji; CircleDot vs Circle; AirmailEdge 8px vs DESIGN 12px; yours pill louder than title.
