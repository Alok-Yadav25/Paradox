# PARADOX — premium landing art direction

The landing page uses editorial neo-noir typography, quiet brass rules, textured case-file covers, and a cinematic desk illustration. Primary interactions remain live game controls; artwork contains no authoritative evidence or gameplay information.

Creator credit: **Made by Alok Yadav**. Profile: https://github.com/Alok-Yadav25. The hero, footer, main menu and Credits link to this exact profile using `rel="noopener noreferrer"`.

## Original hero artwork

- Final asset: `frontend/public/assets/images/vesper-study-hero.webp`
- Dimensions: 1672 × 941 pixels.
- Encoded size: 140,348 bytes (WebP quality 84).
- Generation mode: built-in `image_gen.imagegen`; no API-key CLI fallback.
- The selected PNG was inspected and converted to WebP with the native ARM64 cwebp encoder. The final asset is bundled locally.
- Provider terms apply to generated project artwork. It is not a third-party stock asset and is not represented as a public-domain photograph.

## Exact generation prompt

Use case: stylized-concept. Asset type: original widescreen 16:9 key art background for PARADOX, a premium neo-noir detective browser game. Create a cinematic, richly detailed, filmic detective's private study at night in fictional Vesper City. Composition for a website: the LEFT 42 percent is deep charcoal atmospheric negative space with very little detail, for large ivory typography to be added later in HTML. On the RIGHT, a substantial aged walnut desk at an oblique angle, a lit vintage green banker's lamp casting a pool of warm antique-gold light across a sealed manila investigation file with a dark red wax seal, two old photographs, an analog brass pocket watch, a black rotary telephone and a magnifying glass. Behind the desk is a tall rain-streaked window with soft cold-teal lights of an original metropolitan skyline, and a partial evidence board with paper scraps and restrained red threads on the far right. No people. Beautiful material detail: patinated brass, textured paper, rain on glass, dark walnut. Restrained fine film grain, faint volumetric light. Premium original narrative game key art, realistic cinematic photography with painterly polish, deliberate contrast, warm gold and cold teal, muted ivory and obsidian black. Important: subject concentrated on the right, no text, no letters, no logos, no watermarks, no UI, no purple, no neon cyberpunk, no gore. Landscape aspect ratio 16:9, high detail.

## Interface decisions

- The original illustration is the initial hero background. The 3D study is loaded only when selected, avoiding a running WebGL canvas for a visitor reading the page.
- The interactive clock deduction requires inspection before comparing witness statements.
- Suspect tabs support keyboard arrows, Home and End.
- Mobile navigation has a real expand/collapse control and Escape support.
- Timed investigations link to the case archive with timed mode selected.
- Body copy respects the existing text-scale setting. Reduced motion and high contrast remain available.
- Case cards launch their actual case definitions. No invented player counts, ratings or fake loading states are displayed.
