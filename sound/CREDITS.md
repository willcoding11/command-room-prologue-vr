# Sound credits: Command Room prologue v5

## Radio "end of transmission" (PTT release) on FLEET CONTROL lines r01b-r05b and r01c-r05c
- **Sound:** "Walkie-talkie end of transmission"
- **Author:** LukaCafuka (freesound.org), uploaded 2024-10-17
- **Source:** https://freesound.org/s/760245/ (https://freesound.org/people/LukaCafuka/sounds/760245/)
- **Licence:** Creative Commons 0 (CC0 1.0, public domain dedication). Free to use, including commercially; no attribution required (credited here anyway).
- **What it is:** a real recording of an ELBEX GT 410 walkie-talkie when the transmit button is released (Zoom H1n), 0.43 s.
- **File used:** the public HQ preview MP3, `https://cdn.freesound.org/previews/760/760245_16236894-hq.mp3`.
  The original WAV download needs a Freesound login. A copy is kept at
  `audio/radio-preview/src/eot/freesound_760245_LukaCafuka_walkie-talkie-end-of-transmission_CC0.mp3`.
- **How it's used:** band-limited to the radio channel (400-3300 Hz) with light saturation, placed where the carrier hiss drops, about 15 dB under
  the voice. The same treatment is used on every line (`audio/radio-preview/src/r0xb.py`).
- **c versions (r01c-r05c):** the same recording, edited tighter. Its 60 ms "kshh" is kept and its button "tk" is moved from 270 ms to 85 ms
  after it. It's EQ'd into the voice band (400-3300 Hz, +3 dB at 2 kHz) with light saturation and set about 9 dB under the voice.
  It hits 2-25 ms after the last word, with the carrier hiss cut on the click. The edit is saved as
  `audio/radio-preview/src/eot/eot_v3_edit_from_freesound_760245.wav` (`src/r0xc.py`).

## Radio click in end-of-transmission option D (`audio/radio-preview/eot_D.mp3`, `eot_options.mp3`)
- **Sound:** "radio_click_2.flac" by qubodup (freesound.org)
- **Source:** https://freesound.org/s/67621/ (https://freesound.org/people/qubodup/sounds/67621/)
- **Licence:** Creative Commons 0 (CC0). The author made it from public-domain US military government video material.
- **What it is:** a real radio key click of about 57 ms.
- **File used:** the public HQ preview, `https://cdn.freesound.org/previews/67/67621_71257-hq.mp3`. A copy is at
  `audio/radio-preview/src/eot/freesound_67621_qubodup_radio_click_2_CC0.mp3`.
- **How it's used:** trimmed to the 45 ms click, band-limited to 300-3300 Hz, about 9 dB under the voice, right on the carrier cut (`src/eot_opts.py`).
- Options B and C are synthesized in `src/eot_opts.py` and contain no third-party audio. Option A adds no sound.
- Also auditioned and not used: "Radio Click" by iwanPlays, https://freesound.org/s/482028/ (CC0). Nearly all its energy is above 3 kHz, so it disappears in the radio band.

## Other CC0 candidates auditioned for the c versions (not used)
All are Creative Commons 0 on freesound.org; each was checked on its page on 2026-12-08.
- "Portable two-way radio" by lextrack, https://freesound.org/s/346323/. A Motorola handheld, but its two bursts are tonal (beep-like). Rejected: no beeps.
- "Radio Sign Off / Squelch" by JovianSounds, https://freesound.org/s/524205/. Crackle plus a ~0.1 s squelch burst. Rejected: no squelch bursts.
- "End radio transmission" by ReadeOnly, https://freesound.org/s/47646/. A 0.3 s static burst from a toy walkie-talkie. Rejected: a squelch burst, and too long.
- "Walkie Talkie.mp3" by RangerRich68, https://freesound.org/s/686358/. Real two-way traffic, but the carrier drop is buried and can't be cut cleanly.
