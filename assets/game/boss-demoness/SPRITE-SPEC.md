# Demoness Boss Sprite Spec

Locked base render:
- `demoness-boss-single-master.png`

Working frame format:
- Cell size: `128x256`
- Direction rows: `down`, `left`, `right`, `up`
- Rendering style: pixel art, transparent background, nearest-neighbor safe
- Boss treatment: large mini-boss, not trash-mob scale
- Frame occupancy target: roughly `88-92%` of cell height with a broader silhouette than the mage
- Pose direction: commanding, elegant, and dangerous rather than generic grunt animation

Planned sheet pack:
- `demoness-idle.png`: `8 x 4` frames
- `demoness-move.png`: `10 x 4` frames
- `demoness-attack.png`: `8 x 4` frames
- `demoness-flinch.png`: `4 x 4` frames
- `demoness-hit.png`: `4 x 4` frames
- `demoness-fell.png`: `8 x 4` frames

Current generation target:
- `demoness-keypose-card.png`

Keypose card layout:
- `4` direction rows
- `8` columns
- Columns represent: idle, walk-contact, walk-passing, attack-windup, attack-strike, flinch, hit-stagger, fall-start

Mini-boss rules:
- Do not author her like the current orc/goblin strips
- Preserve a premium boss silhouette in every frame
- Keep the head, crown, horns, and skirt readable even during attack and hit poses
- Movement should feel heavy, controlled, and important rather than fast grunt locomotion

Design locks:
- Heart-shaped fused blonde crown
- Large exposed alien-demon forehead
- Rooted front-center hair peak
- Deep red horns integrated into the crown
- Thick round dark glasses
- Black-and-purple gothic dress
- Demon tail
