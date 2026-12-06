---
name: monocular-drafting
description: How to draw houses in Monocular with the monocular_* tools - the sketch format, sensible residential sizes, and the sketch -> build -> check -> export workflow. Use whenever the user asks to sketch, change, draw or export a building in Monocular.
---

# Drafting in Monocular

Monocular (Mac) must be open with **Settings > Connect AI agent** ticked. If a tool says Monocular isn't
connected, tell the user exactly that and stop.

## Workflow
1. `monocular_status` first: see what is open (model, site, units, sketch).
2. Changing an existing design: `monocular_get_sketch`, edit the items, then `monocular_set_sketch` (or
   `monocular_add_items` / `monocular_remove_items` for small changes). Never throw away the user's sketch
   without saying so.
3. `monocular_build` after every sketch change.
4. Check your work: `monocular_plan_image` for each floor you touched, and look at it. Walls should meet, rooms
   should close, doors should not open into each other or onto stairs, furniture should not block doors or stairs.
   Fix and rebuild before reporting.
5. Only then export: plan/elevation images, `monocular_update_sheets` + `monocular_export_sheets_pdf` for the
   drawing set, `monocular_save_project` for the .monocular file. Tell the user where each file was saved.

## Sketch format (metres)
Plan coordinates `[x, y]`, **y down the page** (negative y is up). `f` = floor (0 ground; floors are 2.7 m apart).
- Rooms are closed loops of `wall` items meeting exactly end to end (same coordinates). Split a wall where
  another wall tees into it.
- `window` / `door` `pts` lie on a wall line, inside that wall's ends.
- A slab or terrace is a closed loop of `slab` edges (one item per edge). Two slabs must not share a corner
  point (offset by 50 mm) or a stray edge is drawn.
- `stair` runs along `rot` (0 climbs toward +x, 90 toward -y...). It needs its full run plus about 1 m clear
  at the top and bottom, on both floors it connects. It cuts the floor above on BUILD.
- `obj` furniture: keep 600 mm clear in front of doors, robes and benches; never over a stair.

## Residential sizes (Australian practice; use the user's own if they give them)
- External walls 0.27 (brick veneer) or 0.23 (double brick); internal 0.09-0.11.
- Doors: internal 0.82 x 2.04; entry 0.92-1.2; double 1.64; wet areas can be 0.72.
- Windows: sill 0.9 (bedrooms/living), 1.5 (bathrooms, awning), head 2.1-2.4.
- Bedrooms at least 3.0 x 3.0 (main 3.4 x 3.6 plus robe); hallways 1.0-1.2 wide; bathroom about 2.4 x 2.4.
- Stairs: risers 115-190 mm, goings 240-355 mm, 2R+G 550-700; width 0.9-1.0.
- Ceiling height 2.4-2.7.

## Units
`monocular_set_units` switches drawings between metric and imperial (feet-inches, US scales). The sketch is
always in metres.

## Honesty
Monocular's built models use placeholder materials unless finishes are set. Never invent a specification;
say what is assumed.
