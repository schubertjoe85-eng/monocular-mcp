# Monocular plug-in for Claude Code

Lets **Claude Code** (and other AI agents that speak MCP) work in **Monocular Desktop** on your Mac: sketch a plan,
build the 3D model, place it on its real site, draw plans and elevations, and export the drawing set.

## Set up (once)

1. Install **Monocular Desktop** 0.1.61 or later from the Mac App Store.
2. Install [Claude Code](https://claude.com/claude-code) (it needs Node.js 18 or later).
3. In Claude Code, install the Monocular plug-in:

   ```
   /plugin marketplace add schubertjoe85-eng/monocular-mcp
   /plugin install monocular@monocular
   ```

   (Or, without the plug-in system: `claude mcp add monocular -- npx -y github:schubertjoe85-eng/monocular-mcp`.)

4. In Monocular Desktop, open **Settings** (the gear) and tick **Connect AI agent**.

## Use it

Start Claude Code (`claude`) and ask, for example:

- "Use Monocular: what's open?"
- "In Monocular, sketch a 10 × 8 m house with two bedrooms, a living room and a glass front door, build it and save the ground floor plan."
- "Place it at 12 Example Street, Canberra, then export the north elevation and the sheet set as a PDF."

Drawings, images and projects are saved to **Desktop › Monocular agent** unless you name another place.

## What the plug-in includes

- The Monocular MCP connection (16 tools, listed below).
- A drafting skill, so Claude knows the sketch format, sensible house sizes, and to check each plan before exporting.

## Privacy

Monocular only connects to this plug-in on your own Mac (127.0.0.1). It runs only Monocular's own commands
(sketch, build, place, draw, export): the agent can't run code in Monocular or read your files through it.
The setting is off until you turn it on.

## Tools

monocular_status · monocular_get_sketch · monocular_set_sketch · monocular_add_items · monocular_remove_items ·
monocular_build · monocular_set_site · monocular_set_north · monocular_set_units · monocular_plan_image ·
monocular_elevation_image · monocular_view_image · monocular_update_sheets · monocular_export_sheets_pdf ·
monocular_save_project · monocular_open_project

Support: https://schubertjoe85-eng.github.io/app-pages/monocular-support.html · schubertjoe85@gmail.com
