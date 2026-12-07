# Phase 13G video fixtures

These four short clips are generated deterministically from scratch by the
repository's own code:

- `sample.mp4` and `sample.mov`: H.264 video and AAC audio in ISO BMFF.
- `sample.webm`: VP8 video and Opus audio in WebM/Matroska.
- `sample.mkv`: H.264 video and AAC audio in Matroska.

They contain a 320x240 animated canvas (colour sweep, moving marker, frame
counter) and two 440/660 Hz tone channels for two seconds. No third-party
media, stock footage, music, fonts, or external executables were used.
Generation runs in Chromium through the installed Mediabunny package and the
browser's own Canvas/WebCodecs encoders:

```powershell
npm run build
node scripts/gen_phase13g_fixtures.mjs
```

The generator entry point is `scripts/phase13g_fixture_entry.ts`. Encoder
output can vary slightly between browser versions, so the checked-in bytes are
the canonical test fixtures and should only be regenerated deliberately.
These fixtures are part of this repository's test data and carry no separate
redistribution obligations or third-party licence notices.
