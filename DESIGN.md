# COMMAND ROOM prologue: the VR cutscene (design)

Everything from the first frame up to, but not including, the battle, as a WebXR cutscene for the Meta Quest 3S,
in the Quest browser. It ends on FLEET CONTROL's "All ships. Weapons free." (r06) and cuts to black before the first
shot is fired (battle + 1.75 s; the guns open at + 1.8 s). The line finishes in the black, and then a "watch again"
card appears.

- Live: https://willcoding11.github.io/command-room-prologue-vr/ (repo willcoding11/command-room-prologue-vr)
- Source: `vr/src` (VR-only code), built into `vr/site` by `vr/tools/build.sh`. The site root is the Pages repo.
- Length: 81.85 s of picture (the film's 0-91.85 s with the 10 s moons scene cut), then about 1.3 s of r06 over
  black, then the end card.

**v3 (2026-12-10).** The user watched v1 and then v2 on the Quest 3S. v2 (one scale, everything straight ahead at eye
level, riding along with the ships) "lost its life": "there's no movement now in the beginning", "I liked the
top-down feel more", "the enemy ships are inside the planet?", "I'm INSIDE a ship", "the planet feels way too close
and doesn't feel big enough". v3 keeps from v2:
- one ship scale (S = 36 units per metre: a flagship is 0.89 m long, an ark 0.72 m, a fighter about 1 cm)
- one forward heading and nothing above eye level
- every scene starting with its subject ahead
- hard cuts and the moons scene cut (a ripple edit; the sound crossfades over 0.6 s; r02 at VR 55.7 s)
- upright captions and the VR Battle Room's stars

It brings back from v1, and fixes:
- **A command table.** You stand still above the action and look slightly DOWN onto it (15-40 deg), with the
  ships 2-5 m away (closer in the close-ups). Looking down is fine; looking up never happens.
- **Movement.** The camera does not move at all; the film's ships move through the space:
  - Ardent comes out of the warp and at you, then passes across
  - the flagships warp in and slow into formation
  - fighters drop and form up
  - the arks advance toward you
  - squads stream out

  Each scene starts with its subject within +-25 deg; moving action stays inside a +-45 deg forward arc.
- **The giant is huge and far:** a sphere 1 km away and 42 deg across (the film's is 13 deg), lit like the film,
  drawn behind every ship. The moons are 700 m away. The stars are behind it (1.5-2.3 km).
- **Nothing intersects the planet, and the viewer never clips into a ship.** Both are automated checks in the box
  test, run on every scene at 60 moments, and a failure fails the test.

The look-here glow stays off. Sections 2, 3 and 5 below are the v3 design (v1 and v2 are in git history). Section 1
(the research) is unchanged.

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

## 2. VR cinematic rules applied (v3)

1. **One scale:** S = 36 world units per metre everywhere (1 unit = 100 m), so a ship is always the same size. The
   viewer's distance does the framing, never resizing.
2. **A command table, looked down onto:** you stand above the action and look 15-40 deg down onto ships 2-5 m away
   (1.6-2 m in the close-ups of Ardent's bow and the hero ark). This is the "top-down feel" of v1, without v1's
   changes of scale.
3. **The ships move; the camera does not.** Every scene is a fixed viewpoint: no rotation, no translation, no riding
   along. The life comes from the film's own motion passing through the table (section 3).
4. **One heading, nothing above eye level.** "Forward" is fixed when playback starts. Each scene's world is placed
   (yaw only, level) so that its subject starts within +-25 deg of straight ahead and is never above eye level (+5
   deg). Moving action may travel across the view but stays inside +-45 deg.
5. **Hard cuts** on the film's own cut points (plus the two in-shot cuts: deploy bay -> fleet, emerge close -> line).
   The heading never changes across a cut. The final cut to black, before the guns, is a hard cut.
6. **Level horizon:** no roll, no pitch. The sun's glare card stays level.
7. **The viewer is never in or near a ship:** the eye stays at least 0.5 m outside every hull's bounding box, all
   the time (an automated check).
8. **Sound:** voices and music are centred, as in the film. The one-shot effects lean a little toward straight
   ahead if you look away.
9. **Comfort:** seated, a black pre-roll while the head pose settles, no flashing (the film's guards against
   sub-pixel blinking are kept), and upright captions 0.42 m below the eye line at 1.6 m.

### The giant, the moons and the stars

- **The giant:** a real sphere with the film's planet shader and light, drawn in the sky pass behind every ship. It
  is 1 km away (stereo infinity: it reads as huge and far, never close) and 42 deg across, more than three times
  the film's 13 deg. On the fleet's heading it fills the view beyond the table.
- **The moons:** 700 m away, seen through the same angular zoom about the giant's centre (x3.2: every direction away
  from it and every apparent size). They sit well out beside it, and some are outside the forward view.
- **No ship is behind the planet:** every posed ship, at every checked moment, is ray-tested against the giant's and
  the moons' spheres. The farthest ships (the arks at the start of contacts) are about 90 m away, far in front of
  the giant's surface at about 640 m.
- **The stars:** the VR Battle Room's: 1800 points, 1.6 px, blue-grey 0x8899bb, no size attenuation, no tone mapping,
  travelling with your head. Their shell is 1.5-2.3 km here (90-140 m in the Battle Room) so that they sit behind the
  giant; at either distance they are at stereo infinity, so they look the same. The film's starfield, Milky Way band
  and telescope field are hidden.

## 3. Per-scene staging (v3) and what moves

Each place is written relative to the film's own world (Ardent's arrival line, Ardent's rest point, the fleet
heading F04, the hero ark's hold) in `vr/src/stage.js`. Film times are from `js/timeline.js`; VR times are after the
moons cut.

The measured columns come from the box test (`checks` phase, 60 moments per scene, `checks.json`):
- start az / el: the subject at its first moment, in degrees (az + right, el + up)
- arc az: the subject over the whole scene
- distance: the subject in metres
- nearest hull: the closest any hull comes to the eye, in metres (the limit is 0.5)

| # | Scene | VR time | Where you are | What moves | Start az / el | Arc az | Distance | Nearest hull |
|---|---|---|---|---|---|---|---|---|
| 1 | warp | 0.00-8.10 | On Ardent's arrival line, 3.2 m ahead of where it drops out of warp and 1 m above it, looking back down the line. | Ardent's light streak comes straight at you out of the dark, snaps into the ship ahead and below, and the ship keeps coming, closing from 5 m to 1.8 m. | [8.6,11.2] / [-18.8,-14.6] | [6.3,22.1] | 1.77-5.18 m | 1.66 m |
| 2 | passby | 8.10-16.62 | Beside its line on the sunlit side, 2 m out and 0.8 m up. | Ardent, all drives burning, passes across in front of you from the right (+24 deg) to the left (-45 deg). | [1.3,24.2] / [-21.8,-20] | [-44.6,24.2] | 2.24-3.04 m | 2.1 m |
| 3 | arrivals | 16.62-25.62 | The table from the fleet's sunlit flank, 5 m out, 22 deg down. | Ardent slows into place, and the four other flagships warp in one after another and decelerate into the wedge beside it. | [3,14.2] / [-23.2,-22.3] | [-9.3,14.2] | 4.76-5.34 m | 2.3 m |
| 4 | bay | 25.62-33.12 | Just off Ardent's bow, 0.2 m above it, looking back along it. | Ardent's doors open and its fighters drop out underneath; the fleet's fighters start forming up. | [-15,-9.7] / [-8.3,-5.1] | [-15,-9.7] | 1.63-2.49 m | 1.6 m |
| 5 | fleet | 33.12-42.12 | Behind and above Ardent, 3 m out, about 33 deg down. | The fighter blocks spread and settle round Ardent, with the wedge on either side and the giant filling the view beyond. | [-24.6,24.6] / [-36.7,-29.1] | [-26.4,26.5] | 3.26-4 m | 3.14 m |
| 6 | talk | 42.12-49.12 | Lower, behind the fleet, 4 m out, 17 deg down. | The fleet holds against the giant; r01 "All ships accounted for." | [-19.8,19.9] / [-18.6,-15.2] | [-19.8,19.9] | 3.93-4.78 m | 3.78 m |
| 7 | contacts | 49.12-60.12 | Out in front of our line, 2 m up, looking toward the giant. | The seven arks come in out of the giant's direction, from 90 m to 6.4 m, slowing as they come, and stop in a wall across the table; r02 "Seven ships inbound." | [-4.1,4.2] / [-1.7,-1.3] | [-44.1,44.1] | 6.38-90.22 m | 6.29 m |
| 8 | emerge | 60.12-66.52 | 1.8 m from the hero ark, 25 deg down onto it. | Its squads of four drop out from under the cowl and fly off; the other arks launch beside it. | [-12.2,9.8] / [-27.1,-22.5] | [-12.2,9.8] | 1.67-1.99 m | 0.94 m |
| 9 | line | 66.52-76.12 | Beyond the end of their line, 2.8 m up, looking down along it. | Every ark's squads stream out and form up in front of the line, which recedes diagonally away from you. | [-16.6,15.9] / [-35,-10.3] | [-16.6,15.9] | 4.84-15.52 m | 4.47 m |
| 10 | standoff | 76.12-81.85 | Behind and above our line (the command table). | Our wedge is below you and their line is across the gap, 23 m away, against the giant. Their hulls light up amber; r06 "All ships. Weapons free." Then a hard cut to black before the first shot. | [-15.5,15.5] / [-39.3,-6] | [-15.5,15.5] | 3.73-22.64 m | 3.59 m |

All 10 scenes pass all four checks: start framing, the +-45 deg arc, the viewer at least 0.5 m outside every hull,
and no ship behind the planet. The closest any hull comes is 0.94 m: a neighbouring ark in the emerge close-up.
The moons scene (s07, film 49.10-59.10) is not in the VR version.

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
- **New:** `stage.js` (the scenes and their places, the moons cut as an edit list), `vr-audio.js` (main.js's cue
  maths on Web Audio, sample-accurate, played through the edit with a 0.6 s crossfade at the join; the picture clock IS
  the audio clock), `vr-ui.js` (the black after the cut, captions, cards), and in `vr-main.js` the planet layer and
  the Battle Room stars.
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
- **LOD per role:** flagships and arks use the near LOD everywhere (at one scale they are the big shapes, and the
  close scenes are a metre from them); fighters, Shards and cruisers use the far LOD (about 1 cm long at S 36).
- **Planets:** the giant is a 96-segment sphere and each moon is 48 segments.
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
| warp | 10-16 | 0k-36k | 0.1-0.9 ms |
| passby | 20 | 41k | 0.3-0.5 ms |
| arrivals | 22 | 47k-190k | 0.2-0.4 ms |
| bay | 42-58 | 266k-268k | 0.3-0.6 ms |
| fleet | 30 | 279k-280k | 0.6-0.8 ms |
| talk | 28 | 280k | 0.6-0.7 ms |
| contacts | 32 | 382k-387k | 0.6-1.1 ms |
| emerge | 24 | 384k-440k | 1.2-1.6 ms |
| line | 30 | 478k-479k | 1.2-2.1 ms |
| standoff | 34 | 489k | 1.4-1.5 ms |

v3 measures in the stills (both eyes). The heaviest scene is the standoff at 0.49M triangles, inside the ~1M
budget. The director's CPU is under 2.1 ms on x86 in every still; the worst profile sample is 1.9 ms. The earlier
versions' numbers are in git history.

GPU frame time on the actual Quest 3S could not be measured here (no headset in the loop). See "unverified" below.

## 6. Controls

None needed: after ENTER VR, it plays. Controllers: **A / X** pause and resume, **B / Y** restart. At the end:
A / X, trigger or a pinch watches it again. Hands-only and no-input both just play. On a desktop browser, **WATCH ON
SCREEN** previews it (drag to look, Space to pause, R to restart).

## 7. Unverified

- Never run on a real Quest 3S. The frame rate, the comfort of each scale, and the readability of small dots are
  untested in the headset. The emulator checks the WebXR path, stereo views, timing, and the draw-call and triangle
  counts only.
- The v3 staging was checked numerically and in emulator screenshots (level and with the head pitched 25 deg down),
  not in the headset. Still to judge on the Quest:
  - the table distances (ships 2-5 m below, the arks' wall 6.4 m away)
  - how much the downward look (up to 40 deg in the fleet and standoff scenes) suits a seated viewer
  - the darkness of the emerge close-up (as dark as the film's)
- The Quest browser's audio unlock: the AudioContext is resumed inside the ENTER VR click, which is the documented
  pattern.
