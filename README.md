# Vitrail

A falling-block roguelite set in a haunted stained-glass cathedral. Stack the glass, clear lines to strike monsters, and build a run out of relics, enchanted pieces and bad bargains.

**Play:** https://iamknow0ne.github.io/vitrail/

## Controls

| Action | Touch | Keyboard |
| --- | --- | --- |
| Move | Drag sideways | Left / Right |
| Turn | Tap the right or left side | Up or X / Z |
| Drop faster | Drag down slowly | Down |
| Slam | Flick down | Space |
| Hold | Flick up | C |
| Vigil (stop time) | Tap the eye | V |
| Vials | Tap a vial | 1 to 4 |
| Pause | Pause button | P |

On-screen buttons, screen shake and bright flashes can be switched in Settings.

## Languages

English and French. The game follows the browser's language on first launch, and Settings can change it at any time. To add a language, add a dictionary to `LANGS` in `i18n.js`.

## Code

Plain HTML and JavaScript, with no build step. Needs a browser with WebGL 2.

- `index.html`: page and styles
- `i18n.js`: language handling and French text
- `gfx.js`: WebGL 2 renderer and shaders
- `audio.js`: synthesised music and effects
- `data.js`: pieces, relics, vials, monsters, events
- `game.js`: rules and board drawing
- `ui.js`: screens, run flow, saving and input

To run it locally: `python3 -m http.server`, then open http://localhost:8000. Progress is saved in the browser.
