# Winter kittens

Winter pictures that move all day on an old laptop. No server, no internet, nothing to install.

**Open `kittens3d.html` by double click.** Keep the folder `3d` next to it.

Three kittens roll snowballs and build a snowcat, a snowman of three balls or a snowmouse, never the same twice in a row. Hats, scarves and sizes change.
Then they admire it, throw snowballs, chase each other, doze, and in the end one jumps in, all jump in, or they knock it down with snowballs. One round takes about two minutes.

| Key | Does |
|---|---|
| 1, 2, 3 | Light: night, dusk, morning |
| S | Light, normal or heavy snow |
| H | HD graphics on or off. Off: 20 pictures a second and less detail, for a quieter fan |
| N | Finish this one and start the next, once it is built |
| T, F, D | Text, full screen, speed readout |

`index.html` is the earlier flat version: village, snow globe, world, cities and the kittens in three places.

## What is real in the 3D scene
- **Light:** moon and lantern throw moving shadows. The lantern swings in the wind and its light swings with it. Tree, windows and the snow itself give light too; the windows throw warm patches on the snow.
- **Air:** far things are a little soft and hazy, and bright spots there glow.
- **Smoke:** hot air rises from the chimney, cools, and the wind bends and tears it.
- **Snow:** flakes drift in gusts and pile up where they land. Steep snow slides, heaps grow round and merge, deep snow packs down. Roof, branches and lantern let go of their load when it gets too heavy.
- **Snowballs** grow by the snow they pick up and leave a track. When the snowcat breaks, the lumps fall, roll, hit each other and sink in.
- **Kittens** have a skeleton, fur in layers, three gaits (walk, trot, gallop) with feet that stand still on the ground and leave prints, and a scarf and tail that swing. They are pushed, they jump and they land by weight and speed.
- Helped along: a ball packs more snow than its track alone would give, and the throws while building always hit. Snowballs at friends can miss.

## If it is slow or the laptop gets warm
The page lowers the detail by itself when it cannot keep up, remembers that, and tries again after ten minutes. Press H to switch HD graphics off. It needs a browser with WebGL 2.

## Files
| File | What |
|---|---|
| `3d/gl.js` | Matrices, shared light, shadow maps, textures, shapes from distance functions |
| `3d/snow.js` | Snow physics: ground, flakes, lumps, powder |
| `3d/kitten.js` | Body, fur, eyes, steps, scarf |
| `3d/world.js` | Tree, cabin, lantern, smoke, forest, sky, snow loads |
| `3d/story.js` | What the kittens do |
| `3d/main.js` | Camera, drawing, speed control, buttons |
| `3d/assets.js` | Fir twigs and forest trees rendered for the New Year dashboard in this repository, stored as text |

Made with the AI Claude Code (Claude Opus 5.6, Anthropic).
