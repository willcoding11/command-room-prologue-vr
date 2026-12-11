# COMMAND ROOM prologue: the VR cutscene (design)

Everything from the first frame up to, but not including, the battle, as a WebXR cutscene for the Meta Quest 3S,
in the Quest browser. It ends on FLEET CONTROL's "All ships. Weapons free." (r06) and cuts to black before the first
shot is fired (battle + 1.75 s; the guns open at + 1.8 s). The line finishes in the black, and then a "watch again"
card appears.

- Live: https://willcoding11.github.io/command-room-prologue-vr/ (repo willcoding11/command-room-prologue-vr)
- Source: `vr/src` (VR-only code), built into `vr/site` by `vr/tools/build.sh`. The site root is the Pages repo.
- Length: 81.85 s of picture (the film's 0-91.85 s with the 10 s moons scene cut), then about 1.3 s of r06 over
  black, then the end card.

**v2 (2026-12-10), after the user watched v1 on the Quest 3S.** All seven notes are applied:

1. One scale for the whole piece, S = 36 units per metre (the talk scene's 40, a touch bigger: a 32-unit flagship is
   0.89 m long, an ark 0.72 m).
2. The moons scene is cut: a ripple edit in picture and sound. The sound crossfades over 0.6 s across the join, and
   r02 plays 10 s earlier in VR time (55.7 s) than in the film (65.7 s).
3. The viewer never turns their head and never looks up. There is one forward heading for the whole piece (the
   head's yaw when it starts). Every scene's subject is framed straight ahead, at or just below eye level, inside
   +-20 deg across and -13..+9 deg vertically from its first frame to its last (the brief's limit is +-25 / +-15).
   The camera never rotates, and a scene only glides in one straight line at <= 0.25 m/s.
4. Hard cuts, no fades; the heading is the same across every cut.
5. The giant and its moons are real 3D spheres (the film's planet and moon shaders and lighting) at 16-32 m, with
   stereo depth. They are bigger (an angular zoom of 1.8 about the giant, the moons another 2x), so some moons are off
   to the side.
6. The stars are the VR Battle Room's.
7. The captions are upright, face you straight on, and sit 0.42 m below the eye line at 1.6 m. They follow your
   head's yaw gently.

The look-here glow is switched off: with the framing it is not needed. Sections 2, 3 and 5 below are the v2 design.
Section 1 (the research) is unchanged.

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

## 2. VR cinematic rules applied (v2)

1. **One scale.** S = 36 world units per metre everywhere (1 unit = 100 m), so a ship is always the same size: a
   flagship is 0.89 m, an ark 0.72 m, a fighter about 1 cm. The fleet scenes are a tabletop. The close scenes put
   you about a metre from a flagship or an ark.
2. **One heading; you never turn.** "Forward" is fixed once, when playback starts. Each scene's world is placed
   (yaw only, level) so that its subject is straight ahead, so a seated viewer can watch the whole piece without
   turning their head or looking up.
3. **The subject stays in a comfortable cone.** It stays inside +-20 deg across and -13..+9 deg vertically (a margin
   inside the brief's +-25 / +-15), from the scene's first frame to its last.
4. **No camera rotation; translation only.** Within a scene the view either holds still or glides in one straight
   line at a constant speed (at most 0.25 m/s, in passby and warp, riding along with Ardent).
5. **Hard cuts** on the film's own cut points (plus the two in-shot cuts: deploy bay -> wide, emerge close -> wide).
   The final cut to black, before the guns, is a hard cut too.
6. **Level horizon:** the world's up is always up, with no roll and no pitch. The sun's glare card stays level.
7. **Sound leads gently:** the one-shot effects lean a little toward straight ahead if you look away. Voices and
   music stay centred, as in the film.
8. **Comfort:** seated, with a black pre-roll while the head pose settles, no flashing (the film's guards against
   sub-pixel blinking are kept), and upright captions below the eye line.

### How the framing is computed (`vr/src/stage.js` autoFrame)

Each scene is framed from the film's own posed world, not by hand, so it keeps working if a shot changes:

1. At load, the director poses each scene at 12 moments.
2. The scene's subject is read straight from the director's instanced ship pools: the centre, nose and tail of
   every posed carrier, fighter, ark or Shard, filtered to the scene's subject.
3. The scene's straight-ahead direction is chosen per scene: the film camera's own direction, the fleet's heading,
   or broadside to Ardent.
4. The glide follows Ardent or the subject's centre, capped at 0.25 m/s.
5. For a straight-ahead direction and a glide, the cone's limits are linear in the eye position. At a fixed depth,
   the sideways and vertical limits are separate intervals, so a bisection on the depth finds the closest eye that
   keeps every point inside the cone at every moment. The eye is centred in what is left.
6. The test (tools/test-vr.mjs, phase `cone`) re-checks every scene at 15 moments.

### The giant and the moons

The film puts the giant 4e5 units away (13 deg across) and the moons 30,000 units away: flat, at infinity, with no
stereo depth. In VR they are spheres with the film's own planet and moon shaders. They are drawn in the sky pass,
in their true directions, but at a few tens of metres:
- **The giant** sits 15% beyond the scene's farthest subject (16-32 m), so the ships are always in front of it.
- **The moons** sit at 72% of that distance (at least 12 m), in front of the giant.
- **Bigger:** they are seen through an angular zoom of 1.8 about the giant's centre (the giant becomes 23 deg across),
  and the moons are another 2x, so some moons are off to the side (as the user allowed).

### The stars

The film's starfield, its Milky Way band and its telescope field are hidden. The stars are now the VR Battle Room's
(vr-battle-room/js/main.js):
- 1800 points on a 90-140 m shell around your head, travelling with you
- 1.6 px, blue-grey 0x8899bb
- no size attenuation and no tone mapping

## 3. Per-scene staging (v2: one scale, everything straight ahead)

Film times are from `js/timeline.js`; VR times are after the moons cut. Each scene starts with its subject already
straight ahead. The az, el and distance columns are measured by the box test (`cone` phase) across the whole scene:
az is degrees across (+ right), el degrees up/down, and distance is the subject in metres.

| # | Scene | Film time | VR time | Forward / subject | Glide | Subject az | Subject el | Distance | Giant |
|---|---|---|---|---|---|---|---|---|---|
| 1 | warp | 0.00-8.10 | 0.00-8.10 | The film's opening direction. Ardent's streak arrives and it snaps in ahead of you, then cruises on; the view rides along so it stays in front. | rides with Ardent 0.25 m/s | [-19.7,19.2] | [-2,-0.9] | [0.6,1.3] m | 16 m |
| 2 | passby | 8.10-16.62 | 8.10-16.62 | Broadside to Ardent, about 1.2 m off its flank, riding along as it cruises past with its drives lit. | rides with Ardent 0.249 m/s | [-20,20] | [-2.1,-2] | [1.2,1.3] m | 16 m |
| 3 | arrivals | 16.62-25.62 | 16.62-25.62 | The film's direction: behind Ardent, toward the giant. The other four flagships warp in on both flanks; all five end inside the cone. | with Ardent 0.124 m/s | [-20.1,20] | [-2.5,-1.7] | [7.8,9.3] m | 16 m |
| 4 | bay | 25.62-33.12 | 25.62-33.12 | Broadside to Ardent at eye level, 1.2 m away, as the doors open and its fighters drop out and form up. | held 0 m/s | [-20,20] | [-4.4,0.4] | [1.2,1.3] m | 16 m |
| 5 | fleet | 33.12-42.12 | 33.12-42.12 | The fleet's heading, from behind: all five flagships and their fighter blocks on the table, the giant beyond. | drifts with the fleet 0.025 m/s | [-20,20] | [-2.9,-1.5] | [7.8,9.1] m | 16 m |
| 6 | talk | 42.12-49.12 | 42.12-49.12 | The same view and heading: the fleet silhouetted against the giant. r01 "All ships accounted for." | held 0 m/s | [-20,20] | [-2.7,-1.8] | [7.8,9.1] m | 16 m |
| 7 | contacts | 59.12-70.12 | 49.12-60.12 | The same heading: the seven arks come in out of the giant's direction, dark silhouettes against it, and settle into their wall. r02 "Seven ships inbound." | held 0 m/s | [-20,20] | [-2.1,-0.3] | [16,100.2] m | 32 m |
| 8 | emerge | 70.12-76.52 | 60.12-66.52 | The hero ark from its sunlit hood side, about a metre away. Its squads of four drop out from under the cowl and stream across. | held 0 m/s | [-15.4,10.3] | [-2.4,1.6] | [0.6,1.3] m | 16 m |
| 9 | line | 76.52-86.12 | 66.52-76.12 | The film's direction over the line of seven arks, every ark's squads streaming out and forming up. | held 0 m/s | [-20,20] | [-2,-1] | [9.3,18.7] m | 21.5 m |
| 10 | standoff | 86.12-91.85 | 76.12-81.85 | Back behind our fleet, on its heading: our line in front, their line across the giant. Their hulls light up. r06 "All ships. Weapons free." Then a hard cut to black before the first shot. | held 0 m/s | [-20,20] | [-2.5,-0.7] | [7.8,27.6] m | 31.8 m |

The moons scene (s07, film 49.10-59.10) is not in the VR version. All 10 scenes are inside the cone in the v2 test
(`cone: 10/10 scenes inside`). The warp opens on black (the film's own opening), so its subject is measured from
the moment Ardent snaps in.

v1 (the first Quest build) used a different scale per scene (S 0.25-120), turned the scene to where you were looking
at each fade, and faded through black at every cut. The user's notes replaced all of that.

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
- **New:** `stage.js` (the scenes, the moons cut as an edit list, the auto-framing), `vr-audio.js` (main.js's cue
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
- **Planets:** the giant is a 96-segment sphere and each moon is 48 segments (in VR they are spheres 16-32 m away).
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
| warp | 10-16 | 0k-36k | 0-0.5 ms |
| passby | 20 | 36k | 0.2-0.4 ms |
| arrivals | 28 | 79k-222k | 0.3-0.4 ms |
| bay | 42-58 | 266k-268k | 0.4-0.7 ms |
| fleet | 30 | 279k-280k | 0.9-1.3 ms |
| talk | 28 | 280k | 0.6-0.7 ms |
| contacts | 32 | 382k-387k | 0.7-1.2 ms |
| emerge | 26 | 384k-440k | 1.3-1.6 ms |
| line | 24 | 445k-447k | 1.4-1.6 ms |
| standoff | 34 | 489k | 1.5-1.8 ms |

v2 measures in the stills. The emerge / line / standoff director CPU is 1.3-1.8 ms; the profile's worst single
sample is 4.4 ms at t = 88. The heaviest scene is the standoff at 0.49M triangles (both eyes), inside the ~1M
budget, and the draw calls are 10-58. In v1 the bay was the heaviest scene at 0.50M; v1's numbers are in git
history.

GPU frame time on the actual Quest 3S could not be measured here (no headset in the loop). See "unverified" below.

## 6. Controls

None needed: after ENTER VR, it plays. Controllers: **A / X** pause and resume, **B / Y** restart. At the end:
A / X, trigger or a pinch watches it again. Hands-only and no-input both just play. On a desktop browser, **WATCH ON
SCREEN** previews it (drag to look, Space to pause, R to restart).

## 7. Unverified

- Never run on a real Quest 3S. The frame rate, the comfort of each scale, and the readability of small dots are
  untested in the headset. The emulator checks the WebXR path, stereo views, timing, and the draw-call and triangle
  counts only.
- The v2 framing was checked numerically and in emulator screenshots only, not in the headset: the size of the
  tabletop scenes at one scale (the fleet at 8-9 m, the arks' wall in contacts at 16 m and more) and how dark the
  arks read against black space.
- The Quest browser's audio unlock: the AudioContext is resumed inside the ENTER VR click, which is the documented
  pattern.
