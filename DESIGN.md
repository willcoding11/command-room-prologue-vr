# COMMAND ROOM prologue: the VR cutscene (design)

Everything from the first frame up to, but not including, the battle, as a WebXR cutscene for the Meta Quest 3S,
in the Quest browser. It ends on FLEET CONTROL's "All ships. Weapons free." (r06) and cuts to black before the first
shot is fired (battle + 1.75 s; the guns open at + 1.8 s). The line finishes in the black, and then a "watch again"
card appears.

- Live: https://willcoding11.github.io/command-room-prologue-vr/ (repo willcoding11/command-room-prologue-vr)
- Source: `vr/src` (VR-only code), built into `vr/site` by `vr/tools/build.sh`. The site root is the Pages repo.
- Length: 91.85 s of picture, then about 1.3 s of r06 over black, then the end card.

## 1. Research: how "Tales from Soda Island" tells a story in VR

*Tales from Soda Island* (Studio Syro, 7 chapters, made entirely in Quill, on Meta Quest TV / Theater Elsewhere) is a
seated, passive animated series. What its makers say about how they present it:

- **A fixed viewpoint, composed like 2D.** Dan Franke: "Very much like 2D compositions, when you look straight ahead
  you have these compositions", and the team fine-tunes each set so the viewer looks where intended ("guiding the
  viewer"). The main action is staged in front of the viewer, and the set wraps around for anyone who looks round:
  "you have to be mindful of space and build the scene all around the viewer" (Road to VR).
- **Movement is kept small.** Peter Ariet: "you have to keep it quite limited and constrained ... you can do
  locomotion, but you can't do it quite crazy." Across the episodes the viewer "slowly moves across the island";
  there are no fast camera moves. (In the later *Art of Change*, Fougnier went further: "the camera never moves. The
  environments are floating to you.")
- **Dense worlds, with attention brought back for the story beats.** The worlds are "so overpopulated with details"
  that viewers explore freely ("a very passive experience ... we let them do it"), and the team works out "how we bring
  the viewer's attention back to where they actually need to focus". Studio Syro also draws attention with sound:
  "you're kind of drawing the attention visually with audio" (*Art of Change*), with a spatialised voice that moves
  through the space.
- **Film grammar for scene changes.** "We've taken more of a film approach ... How did they transition their scenes?"
  Road to VR: "Transitions are cinematic without being immersion-breaking." A cut is expensive to build in Quill,
  so each scene is a long, held space and the changes between them are few and deliberate.
- **Grounding anchors.** Recurring moments return the viewer to a known place, which steadies them between bigger
  scenes.
- **Scale.** No source states a "diorama" or miniature viewpoint for Soda Island. The material shows viewer-scale sets
  built around a seated viewer, plus wide views of the island. The tabletop / giant-viewer scales below are
  therefore my choice: they follow the user's own VR Battle Room (a seated miniature) and the stereo-depth argument in
  section 2, not a confirmed Soda Island technique.

Sources: Road to VR on the series ([1](https://roadtovr.com/?p=169715),
[2](https://www.roadtovr.com/tales-soda-island-quest-2-chapter-5/)); Voices of VR #1297 (Studio Syro, Venice
Immersive 2023) (https://voicesofvr.com/1297-studio-syros-groundbreaking-quill-series-tales-from-soda-island/);
Voices of VR #1446 (*The Art of Change*)
(https://voicesofvr.com/1446-studio-syros-the-art-of-change-is-the-best-immersive-music-video-experience-ive-seen-so-far-pushing-at-the-edges-of-spatial-grammar/);
Meta's series page / blog (https://www.meta.com/blog/new-quill-series-tales-from-soda-island-presents-the-multiverse-bakery-a-galaxy-spanning-vr-short-film/).

## 2. General VR cinematic rules applied

1. **No camera motion that the inner ear disagrees with.** Each scene puts the viewer at one fixed point, or moves
   them in a single straight line at constant speed (no easing inside a scene, no arcs, no shake). The fastest glide
   is under 0.25 m/s at the viewer's scale.
2. **The viewer's head is never turned for them.** The film's pans and follow-cams become places to look. The scene
   is never rotated while it plays. The only re-aim happens inside the black of a fade: the new scene's "front" is
   put where the viewer is already facing (yaw only), so a seated viewer never has to twist round.
3. **Every cut is a fade.** Out over 0.25 s and in over 0.40 s through black, laid on the film's own cut points so
   the timing and the music are untouched. The two in-shot cuts (deploy: bay -> wide; emerge: close -> wide) also
   become fades. The final cut before the guns is a fast 0.12 s fade, so it still reads as a cut.
4. **The horizon stays level.** The rig only ever yaws. The world's up is always up, there is no roll, and the
   sun's glare card stays level (the film turned it with the camera).
5. **Attention cues, gently.** After you have looked more than about 40 degrees away from the action for 1.2 s, a
   soft warm glow pulses at the edge of your view on the side the story is on. It fades once you are within about 25
   degrees. The one-shot effects (the warp arrivals, the deploy and emerge sound designs) are panned toward the action
   too, in the Soda Island spirit of leading with sound. Voices and music stay centred, as in the film.
6. **Scale is chosen for stereo depth.** Stereo depth only reads within about 10 m, and the film's ships are
   kilometres long. Each scene therefore picks a viewer scale S (world units per metre; 1 unit = 100 m): close beats
   at "giant ship" scale (S 0.25 to 2), wide fleet beats as a **tabletop / giant-viewer diorama** (S 40 to 120), where
   the fleet sits 1.5 to 4 m away like a model you could reach into. The film's long lenses become "stand closer"
   (eye distance x tan(fov/2) / tan(28 deg)), not zoom.
7. **Comfort extras.** It is seated, starts with a black pre-roll while the head pose settles, has no flashing (the
   film's ark guards against sub-pixel blinking are kept), and the subtitles sit below the line of sight on a card
   that follows the head lazily (it only re-centres after you turn more than 20 degrees).

## 3. Per-shot staging (film shot -> VR)

Film times are from `js/timeline.js` (whole film: 221 s; the VR cut is at 91.85 s). S is world units per metre. The
eye positions are computed in `vr/src/stage.js` from the same world data the film's cameras use.

| # | VR scene | Film time | Film shot | VR staging | S | LOD |
|---|---|---|---|---|---|---|
| 1 | warp | 0.00-8.10 | black + s01 warp1: locked-off, then pans after Ardent | You stand where the film's camera stands, 81 u (40 m at this scale) off Ardent's rest point, facing the film's opening view. The light streak comes in from your left and snaps into Ardent; you turn your head to follow it (the film's pan). Fade up from black over the film's 0.4 s. | 2 | hi |
| 2 | passby | 8.10-16.60 | s02: fixed camera turning with the passing ship, the giant + moons revealed where the pan ends | Fixed at the film camera's position beside the ship's line. Ardent cruises past with all drives burning; the gas giant and its moons wait where the film's pan ends (the film turns the sky for this shot, and so does VR). Front = between the ship and the giant. | 1.5 | hi |
| 3 | arrivals | 16.60-25.60 | s04: high behind Ardent on its line to the giant, slow push | Tabletop: high behind Ardent at 3/4 of the film's distance, with the giant ahead. The four flagships warp in on both flanks, their streaks starting behind you. A straight glide at a constant 0.15 m/s. | 60 | lo |
| 4 | bay | 25.60-33.10 | s05 deploy 0-7.5: under the belly looking up into the bay | "Giant ship" scale: you hang under Ardent's belly, looking up into the bay. The doors open, and the fighters drop row by row (0.6 s apart), drift, and ignite past you. Held still (the film's small pull-back is dropped). | 0.25 | carrier + fighters hi, rest lo |
| 5 | fleet | 33.10-42.10 | s05 deploy wide 7.5-16.5: high behind the fleet, pulling back | Tabletop diorama: the whole fleet (5 carriers, 120 fighters forming blocks) on a 5 m "table" below and ahead. A slow straight glide back and up (0.2 m/s) as the blocks settle. | 50 | lo |
| 6 | talk | 42.10-49.10 | s06: low behind the fleet, long lens at the giant; r01 "All ships accounted for." | Low behind the fleet, on the film camera's line of sight, 200 u closer (the long lens becomes standing closer). The ships are dark shapes against the giant, which fills its true 13 degrees. The radio line plays centred. | 40 | lo |
| 7 | moons | 49.10-59.10 | s07: slow pan across the giant and its moons, ominous drone | Out ahead of the fleet (the film's position), held still. The film's pan becomes your own look across the giant and the four moons, and the cue glow follows the film's pan if you wander. | 40 | lo |
| 8 | contacts | 59.10-70.10 | s08: long lens down the approach; r02 "Seven ships inbound." | Out beside the arks' approach corridor, ahead of our line (260 u ahead of Ardent, 330 u to the side, 40 up). The seven arks come in out of the dark past the giant, huge and slow, and settle into their wall seen three-quarter on (head-on they were slivers). The look cue points at the wall's centre. | 60 | lo |
| 9 | emerge | 70.10-76.50 | s08e close (r9): beside the hero ark's hood; squads of 4 drop out under the cowl | "Giant ship" scale: 11 u (about 9 m) from the hero ark's near hood, which is a 22 m wall of hull. The orange spill under the lip, and the squads of four dropping out from under it, lining up into wedges and flying off to your right. | 1.2 | ark + Shards hi, rest lo |
| 10 | line | 76.50-86.10 | s08e wide (r9): behind and above the line, slow pull-back | Tabletop: behind and above the line of seven arks at half the film's distance, every ark's squads streaming out and building blocks. A slow straight glide back (0.12 m/s). | 60 | lo |
| 11 | standoff | 86.10-91.85 | s11 standoff (4 s) + the battle's first 1.75 s: their line lights up, r06 "All ships. Weapons free." | Side-on to both lines, with the gap between them across the table (65% of the film's distance) and the same slow creep. The standoff is held through the battle's "wake" (the arks' amber hull glow and the Shards stirring), then a 0.12 s cut to black just before the first shot. r06 finishes in the black. | 120 | lo |

## 4. What is reused, what is forked

- **Unchanged, copied by build.sh:** `js/shots5.js` (every shot function), `world5.js`, `film.js`, `timeline.js`,
  `battle.js`, `bay5.js`, `flight.js`, `battle_sq.js`, `arrive3.js`, `vfx.js`, `shield.js`, `sky.js`, `bodies.js`,
  `fx.js`, `ships.js`, `models.js`, `interiors.js`, `noise.js`, `data/lines.json`, `data/cues.json`, `data/models.json`,
  `audio/lines.json`, the voice files r01 / r02_seven / r06, and the sound files mus_a, music_drone2b, music_drone,
  tension, arrive_s01, arrivals_s04, deploy_s05, emerge_r9, rumble, lights and battle_r7. The film's 2D renders are not
  touched.
- **Forked into `vr/src`:** `film5vr.js` (film5.js without the wrecks, moon close-up, shields and cockpit, which never
  appear before the battle) and `vr-main.js` (main.js's frame logic without the composer: two passes, the sky then
  the set, with the depth cleared between them, rendered for both eyes by WebXR).
- **New:** `stage.js` (the viewer placement above), `vr-audio.js` (main.js's cue maths on Web Audio, sample-accurate;
  the picture clock IS the audio clock), `vr-ui.js` (fade, subtitles, look cue, cards).
- **Models:** the same baked ships, Quest-sized by `vr/tools/lod.mjs`. meshoptimizer attribute-aware simplification
  keeps the UVs, so the same colour / normal / ORM / emissive bakes apply. Each model gets a near LOD and a far LOD
  (wide scenes), and the textures are resized from 4K to 2K (carrier, hangar) or 1K.

## 5. Performance (Quest 3S, 72 fps)

Budget: under ~150 draw calls and ~1M triangles per frame (both eyes) on the Quest 3S's XR2 Gen 2, with no
post-processing. What was done:

- **No post-processing at all** (the film's composer, bloom, grain and SSAA are gone). Tone mapping is done in the
  material pass. 4x MSAA on the XR layer, fixed foveation 0.6.
- **No shadow maps** (the film used them for three hero shots).
- **LOD:** carrier 69k -> 16k / 2.5k tris, cruiser 53k -> 5k / 0.9k, fighter 25k -> 1.2k / 0.3k, ark 10.9k -> 6k / 1.5k,
  hangar 28.7k -> 14k. The giant's sphere goes from 200 to 96 segments and the moons' from 160 to 64.
- **LOD per role, per scene:** the close scenes take the near LOD only for the roles they are close to (the bay:
  carrier and fighters; emerge: the ark and the Shards); everything else stays on the far LOD.
- **The Shards' tracks are baked** (`vr/src/bake.js`): the film's `W.shardHold` is a pure function of time but costs
  ~30 us per craft per call (168 craft = 3-5 ms per frame on x86, far more on the Quest). It is sampled once at 30 Hz
  per craft (4.3 MB, `data/shards.bin`, made in the box with the page's own code) and played back with Catmull-Rom /
  slerp; the release, parked and squad state are still computed exactly. The bake is keyed by the timeline, so a
  stale bake is ignored and the live code runs instead.
- **Fighter hold:** past the battle's start (the 1.75 s the standoff runs on), our fighters' poses are held at the
  battle's start, since the battle flight code (1.9 ms per frame) moves nothing visible before the cut.
- **Instancing** (the film's ship pools, one draw per role). The sprite FX pools are capped (fire 6k, bolts 3k,
  smoke 600) and the glow sprites at 4k.
- **The bay:** the film builds each of the 4 door plates as a whole clipped carrier. In VR they are cut from a
  belly-slab crop of the hull (the only part the clipping ever shows): same look, about 1/40 of the triangles.
- Lights: only the film's sun / bounce / fill, plus the scene-specific bay lamps and the emerge cowl spot.
- **Warm-up:** every scene is rendered once while loading, so no shader compiles during playback.

Measured in ForemanBox (headless Chrome + IWER emulating a Quest 3 in stereo; both eyes counted; `renderer.info`).
The CPU column is the director's time per frame on the box's x86 CPU (the Quest's CPU is roughly 3-4x slower):

| Scene | Draw calls | Triangles | Director CPU (x86) |
|---|---|---|---|
| warp | 16-22 | 18k-70k | 0.1-0.6 ms |
| passby | 32 | 111k | 0.3 ms |
| arrivals | 34 | 87k-122k | 0.3-0.7 ms |
| bay | 48-64 | 500k-501k | 0.6-1.2 ms |
| fleet | 36 | 205k-206k | 0.8-1.2 ms |
| talk | 34 | 179k | 0.6-1 ms |
| moons | 34 | 178k | 0.5-0.7 ms |
| contacts | 38 | 218k-224k | 0.7-1.1 ms |
| emerge | 30 | 361k-539k | 1.5-1.7 ms |
| line | 30 | 265k-267k | 1.6-1.8 ms |
| standoff | 40 | 326k | 1.6-1.8 ms |

Before the Shard bake and the fighter hold, emerge / line / standoff cost 3-8 ms of director CPU (shardHold alone
3.4-5 ms); after them, at most 1.8 ms in the stills (3.0 ms worst single profile sample at t = 88). Profile at
t = 72 (emerge): shardHold 0.30 ms, shardPose 0.40, fighterPose 0.23, formPose 0.17. Emerge was 0.8-1.0M triangles
before per-role LOD and is now 0.36-0.54M; the bay is the heaviest scene at 0.50M, inside the ~1M budget.

GPU frame time on the actual Quest 3S could not be measured here (no headset in the loop). See "unverified" below.

## 6. Controls

None needed: after ENTER VR, it plays. Controllers: **A / X** pause and resume, **B / Y** restart. At the end:
A / X, trigger or a pinch watches it again. Hands-only and no-input both just play. On a desktop browser, **WATCH ON
SCREEN** previews it (drag to look, Space to pause, R to restart).

## 7. Unverified

- Never run on a real Quest 3S. The frame rate, the comfort of each scale, and the readability of small dots are
  untested in the headset. The emulator checks the WebXR path, stereo views, timing, and the draw-call and triangle
  counts only.
- The Quest browser's audio unlock: the AudioContext is resumed inside the ENTER VR click, which is the documented
  pattern.
