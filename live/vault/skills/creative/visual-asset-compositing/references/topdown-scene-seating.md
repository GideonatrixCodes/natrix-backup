# Seating a character on furniture in a top-down sprite scene

Applies to canvas scenes where furniture is a sprite placed on a tile grid and
characters are anchored by their feet (StarNet-style offices, RPG rooms). The
goal is that a seated character reads as *in* the furniture, not standing on it
and not floating beside it.

## Measure the seat, do not guess it

Furniture art is usually authored at an integer multiple of the tile and drawn
**bottom-aligned to the prop's tile box**. So the character's feet anchor is a
signed offset from the prop's **bottom edge**, and the seat surface is a
measurable fraction of the sprite's own height.

1. Read the sprite's per-row alpha coverage, bottom-up. The seat is where
   coverage jumps to near-full width; a narrow band above it is the backrest;
   the sparse rows at the very bottom are legs/a base.
2. Convert to a tile offset: `dy = -(seat_rows_from_bottom / rows_per_tile)`.
   **Negative**, because up is *into* the art. A positive `dy` puts the feet
   below the prop, i.e. on empty floor in front of it.
3. Store the anchor as **data in the prop catalogue**, not in the renderer:
   `"sit": {"dx": 0.5, "dy": -0.30, "face": "north"}` (`dx`/`dy` in tile
   units relative to the prop box; `face` the direction the sitter looks).
   Keep a `seat: true` flag separate from any `work: true` flag a desk carries.

## Draw order decides whether it reads as sitting

- Character **taller** than the furniture (typical: a 144px sprite at 0.25
  scale = 36px tall vs a 12px chair) -> draw the **furniture after** the
  character. The furniture wraps the character's lower body and the torso reads
  above it. Drawing the character last hides the furniture entirely.
- Character **shorter** than the furniture -> the opposite; the character must
  paint over the seat or it disappears behind the backrest.
- Sort key that produces this for free: prop `y` = its **bottom** edge, body
  `y` = its **feet**. Feet above the prop bottom sort the body first, so the prop
  paints over it. Do not add a blanket "seated bodies sort last" nudge - it
  inverts the intended overlap.

## Verify numerically before eyeballing

Composite the real character sprite and the real prop with the renderer's exact
paint order, then count how many of the character's foot rows fall inside the
prop's row span:

- **0 rows** -> the character is sitting on air beside the furniture.
- **a few rows** -> seated; the furniture covers the lower legs.

Run this for every candidate `dy` (old value vs new value) and keep the sheet.
It catches a sign error that reads as plausible in code - `dy` is measured from
the prop's BOTTOM edge, so "on the seat" is negative, and the failure mode is a
character hovering a tile south of the furniture.

## Pair every workstation with a chair

A desk/console/rig is a **work target**, not a seat. Mark it `work`, keep
`seat` on chairs/stools/benches only, and place a chair one tile south of each
workstation so the sitter faces it. A bot assigned to a desk with no chair sits
on air in front of the desk - the most common cause of "they sit on invisible
things". When adding a workstation, add its chair in the same change.
