// Prologue v5 shot list (v4 header kept below) and timeline builder. Pure JS (no three.js) so node tools can run it.
// A shot has `items`, played in order:
//   'id'                 a voice line, after the previous one (+ the shot's gap)
//   number               extra pause (seconds)
//   { mark: 'name' }     remember the current time as a named mark
//   { at: s, id }        a line at a fixed time in the shot (does not move the cursor)
//   { at: s, mark }      a mark at a fixed time
// Shot length = max(min, cursor + tail, end of the last fixed line + tail), rounded up to whole frames.
// Line durations come from the voice manifest (audio/lines.json duration_sec), so new takes re-time everything.
// Beat numbers refer to prologue-beats.md (v4 + USER DECISIONS: no birthday recording, A.R.K. = Artificial,
// Reflective, Kinetic, Admiral killed, 3 survivors, ending on "Those are ours.").
// v4: every shot has a fixed length locked to the score (data/cues.json); lines sit at fixed times inside shots.
// Music: cue A (awe, the horn, unease) 0:00-1:08 | tension build (SFX) to the shot | SILENCE 1 | cue B (the hit, battle,
// fanfare) from the arks lighting up | drain, SILENCE 2 on the moon surface | cue C (dread, chaos) from the crack |
// cue D (empty piano, fragile return, dread) from the way home | the title hit.
const sh = (id, set, dur, items = [], extra = {}) => ({ id, set, min: dur, tail: 0, items, ...extra });
const L = (at, id) => ({ at, id });
const K = (at, mark) => ({ at, mark });
// v5 (PLAN-v5.md): the Star Wars arrival, deployment, the Morse "HIDE", the lone ark and its red laser, the shot, a close
// modern battle, the moons that aren't, the defeat, the warp escape, home six years later, the news. ~4:28.
export const SHOTS = [
  sh('black', 'lantern', 0.5),   // s01 v2: stars (warp1's camera), not black; id kept so cue anchors stay put. s01 v6: 3.0 -> 0.5 (the streak comes sooner)
  sh('warp1', 'lantern', 7.6, [K(1.8, 'snap')]),   // s01 v6: snap 2.2 -> 1.8 (film 5.2 -> 2.3), cruise after it 3.8 -> 5.8 s
  sh('passby', 'lantern', 8.5),   // s02 v11: 6.5 -> 8.5 (the giant + moons reveal lands).      // s02 v6: 4 -> 8 s; s02 v9: 8 -> 6.5 s. Net vs the old 13.0 s opening: +1.6 s (music: one bed, data/cues.json)
  // sh('heading', 'lantern', 6.0),   // 2026-12-08 (user): shot 3 removed; s02 now establishes the giant
  sh('arrivals', 'lantern', 9.0),
  sh('deploy', 'lantern', 16.5),   // s05 v7: 14.0 -> 16.5 (row beats 0.6 s; bay 0-7.5, cut, wide 7.5-16.5)   // s05 v6: 13.0 -> 14.0 (one continuous move, 1.2x slower bay; music continuous again)   // s05 v5 13.0   // s05 v5: 9.7 -> 13.0 (bay + launch 0-7.5, wide 7.5-13.0)   // s05 v4: 9.5 -> 9.7 (the bay mechanism 0-6.2 in one move + the wide 6.2-9.7); v3 9.5, v2 14.0   // s05 v3: 14.0 -> 9.5 s (close 3 / launch 3 / wide 3.5); later shots -4.5 s, music skips 4.5 s under a crossfade at deploy+2.0..3.5
  sh('talk', 'lantern', 7.0, [L(2.2, 'r01')]),   // talk v2 (user, serious): 20.4 -> 7.0 s; m01 m02 c01 c02 p02 c03 cut; one radio line (FLEET CONTROL)
  sh('moons', 'lantern', 10.0),   // moons v1 (2026-12-08): no dialogue (p03, c04, p04 cut); a slow ominous pan over the giant and its moons
  sh('contacts', 'lantern', 11.0, [L(6.6, 'r02')]),   // contacts v1 (2026-12-08, user: ominous, ambiguous): 10 -> 11 s; f02, m04 cut; one FLEET CONTROL line (r02) with quiet around it
  sh('emerge', 'lantern', 16.0, [K(0.0, 'stop'), K(0.6, 'out')]),   // r5 (2026-12-09, critic r1): 16 s, continuous time (no replay in the wide), the arks already at rest, first release at 0.6 s   // r3 (2026-12-09): 14.0 -> 18.5 (close 0-6.5, then the wide replays the launch from its start, 12 s)   // restructure (2026-12-09, user): the arks have stopped; their fighters stream out of the hull seams and form blocks (seen from afar, ominous)
  // [why-we-fight removed 2026-12-09, user] sh('morse', 'lantern', 17.0, [K(1.0, 'stop'), L(2.0, 'r03'), K(3.5, 'hi'), K(8.0, 'reply')]),   // restructure: the arks already stopped in 'emerge', so morse loses its first 3.0 s (v3: 20 s, stop 4.0, r03 5.0, hi 6.5, reply 11.0)
  // sh('debate', 'lantern', 8.0, [L(0.4, 'p12'), L(3.0, 'c21'), L(5.6, 'm15')]),   // 2026-12-08 (user): debate cut
  // [why-we-fight removed 2026-12-09, user] sh('loneark', 'lantern', 18.5, [L(2.4, 'r04'), K(8.0, 'beam'), L(8.8, 'r05')]),   // loneark v3 (user): drift view, r04; behind the ark gliding at our line; the beam holds on Meridian's bow (pulsing hum), r05
  // [why-we-fight removed 2026-12-09, user] sh('shot', 'lantern', 8.0, [K(0.35, 'snap'), K(2.45, 'fire'), K(2.67, 'hit'), K(3.4, 'burst')]),   // shot v4 (user): reflex snap; a rapid burst of 5 bolts, little hits, then the ark bursts apart at once; he banks away right
  sh('standoff', 'lantern', 4.0),   // 2026-12-09 (user): why-we-fight removed; a tense standoff beat, both formations facing each other
  sh('battle', 'lantern', 21.5, [L(0.6, 'r06'), K(0.5, 'wake'), K(1.8, 'fire'), K(3.75, 'peel'), L(9.45, 'x03'), K(16.6, 'b1'), L(16.9, 'f07'), K(18.1, 'b2'), L(+19.1, 'x04')]),   // battle r6 (critic r5 #6): x04 at b2 + 1.0 (it sat on the snap peak)   // battle r4 (2026-12-09, critic r2): wake/guns/peel tightened (fighters by 3.6 s), x03 on T1#3's death (9.28), b2 = b1 + 1.5   // battle r5 (critic r3): 20.0 -> 21.5 (3.4 s after the snap)   // battle r3 (2026-12-09, critic r1): ONE ark dies, staged: b1 = the torpedo impacts, b2 = the spine snap; x03 at the pass kill   // battle v2 (user): the opening, then a VR Battle Room melee (dogfights), three arks burst, false confidence
  sh('moonsmove', 'lantern', 7.0, [L(1.0, 'p10'), L(4.8, 'c23')]),
  sh('crack', 'close', 6.0),
  sh('transform', 'lantern', 12.0),
  sh('launch', 'lantern', 4.0),
  sh('beaten', 'lantern', 22.6, [L(0.4, 'f09'), L(4.6, 'o03'), L(7.8, 'x05'), L(11.0, 'o04'), L(13.8, 'c09'), L(17.6, 'c10'), L(19.8, 'm10')]),
  sh('escape', 'lantern', 11.0, [L(0.4, 'm11'), L(3.3, 'f10'), L(6.6, 'm12')]),
  sh('warp', 'lantern', 9.0, [K(3.0, 'charge'), K(4.6, 'jump')]),
  sh('home', 'earth', 13.4, [L(0.9, 'e01'), L(9.1, 'f11'), L(11.5, 'e02')]),
  sh('news', 'none', 19.4, [L(0.6, 'n01'), L(7.6, 'n04'), L(13.0, 'n02'), L(17.1, 'c24')]),
  sh('title', 'none', 5.0),
];
export const GAP = 0.6;

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 48);

export function matchVoices(lines, manifest) {
  const list = !manifest ? [] : Array.isArray(manifest) ? manifest : (manifest.lines || manifest.items || []);
  const byId = new Map(list.map((m) => [String(m.id), m]));
  for (const l of lines) {
    const m = byId.get(l.id) || null;
    l.voice = null;
    if (m && m.file && +m.duration_sec > 0) {
      const f = String(m.file).replace(/\\/g, '/');
      l.voice = { file: f.startsWith('audio/') ? f : 'audio/' + f.split('/').pop(), dur: +m.duration_sec, radio: m.radio || 'near' };
    }
  }
  return lines;
}

export function buildTimeline(lines, manifest = null) {
  matchVoices(lines, manifest);
  const byId = new Map(lines.map((l) => [l.id, l]));
  let t = 0;
  const shots = SHOTS.map((s) => {
    const shot = { ...s, start: t, marks: {}, lineTimes: [], lineIds: [] };
    let cur = s.lead || 0, lastEnd = 0, first = true;
    const gap = s.gap ?? GAP;
    const place = (id, at) => {
      const l = byId.get(id);
      if (!l) throw new Error('missing line ' + id);
      l.len = l.voice ? l.voice.dur : l.dur;
      l.start = +(t + at).toFixed(3);
      l.shot = s.id;
      shot.lineIds.push(id);
      shot.lineTimes.push([at, at + l.len]);
      return l.len;
    };
    for (const it of s.items || []) {
      if (typeof it === 'number') { cur += it; continue; }
      if (typeof it === 'string') {
        if (!first) cur += gap;
        cur += place(it, cur); first = false; lastEnd = Math.max(lastEnd, cur); continue;
      }
      if (it.at !== undefined) {
        if (it.id) lastEnd = Math.max(lastEnd, it.at + place(it.id, it.at));
        if (it.mark) shot.marks[it.mark] = it.at;
        continue;
      }
      if (it.mark) shot.marks[it.mark] = cur;
    }
    const need = (s.items && s.items.length ? Math.max(cur, lastEnd) : 0) + (s.tail || 0);
    shot.dur = Math.ceil(Math.max(s.min || 0, need) * 30) / 30;
    t = +(t + shot.dur).toFixed(4);
    return shot;
  });
  return { shots, lines, total: t };
}
