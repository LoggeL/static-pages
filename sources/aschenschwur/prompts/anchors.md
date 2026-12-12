# Tower anchor recommendations

Use `towers-1b.png` then `towers-2.png` for the two final 1254 × 1254 RGBA atlases. The first generation, `towers-1.png`, is an intermediate, replaced by `towers-1b.png` for intact flames and wider spacing. Each matching Markdown file preserves its exact generation prompt for built-in image_gen.

Positions in source image pixels, origin top left. The alpha bounds are measured tight at alpha > 10, with exclusive right and bottom edges. Pad them by 6–10 pixels on each side to preserve extra glow. The base anchors are approximate *centres of the bottom ellipse*, useful when placing the plinth exactly on a building pad. The emission point is the suggested origin of the gameplay effect.

| Sprite | Source | Alpha bounds x0 y0 x1 y1 | Ground anchor | Base diameter | Emission | Accent |
| ----- | ----- | ---- | ----- | ----- | ----- | ----- |
| Wachturm | 1b | 197 143 470 507 | 332 468 | 222 | 201 161 | #db6744 |
| Scheiterhain | 1b | 800 70 1041 508 | 920 467 | 240 | 921 185 | #ff7b0e |
| Reifspitze | 1b | 208 728 460 1118 | 333 1078 | 251 | 333 765 | #59eaff |
| Sturmspule | 1b | 795 718 1047 1118 | 921 1077 | 252 | 917 807 | #9562ff |
| Sonnenaltar | 2 | 169 52 474 544 | 322 494 | 305 | 322 149 | #ffd961 |
| Pestkelch | 2 | 776 52 1063 543 | 919 494 | 287 | 920 157 | #95fa11 |
| Nachtglocke | 2 | 170 640 490 1162 | 330 1111 | 320 | 332 1003 | #fa19d5 |
| Bollwerk | 2 | 716 725 1102 1161 | 909 1100 | 386 | 788 762 | #ffab58 |

For real-time scaling use target plinth width divided by base diameter, then subtract the scaled ground anchor from the centre of the building pad. If mirroring horizontally, mirror the emission anchor too.
