# The First Thread: how the film, rooms and still lifes are made

Everything rendered on the site comes from these scripts, run headless in
Blender 5 (Cycles). There are no downloaded models, textures, HDRIs or sounds.

**The rule:** sets, props, thread and fabric may be rendered. A garment on sale
never is. In every scene the model and the outfit are the house's own photograph,
cut out and laid in unaltered; the 3D set only receives its true shadow.

| Script | Makes |
| --- | --- |
| `film.py` | Silk, needle, lotus embroidery, pull-back to the wordmark (200 frames, wide and tall; `encode.sh` times the dissolve from the frame count) |
| `wipe.py` | The silk passing the camera (cloth simulation, transparent) |
| `court.py` | Hero courtyard |
| `worlds.py` | The four collection rooms |
| `still.py` | Atelier still lifes for "Made by hand" and the founder section |
| `box.py` | The Dstyle Box (a proposed packaging concept) |
| `sound.py` | Soundtrack, synthesised from scratch |
| `lib.py`, `emb.py`, `arch.py` | Materials, satin-stitch generator, architecture kit |

## Running it

```bash
# 1. Cut the garment out of the original photograph (macOS, on-device)
swiftc -O scripts/film/mask.swift -o /tmp/mask
/tmp/mask shoots/_Q2A5868.JPG cuts/zard 4096
blender -b -P cuts/matte.py -- zard:blue        # matte.py sits next to the cut-outs

# 2. Render (L = wide, P = tall)
DSTYLE_CUTS=$PWD/cuts blender -b -P scripts/film/court.py -- L 2880 1620 48 renders/hero 60
blender -b -P scripts/film/film.py -- L 3840 2160 16 renders/film4k 0-167

# 3. Lay the photograph into the set, then build web sizes
node scripts/film/compose.mjs renders/hero/L0060.png cuts/zard.cut.png renders/hero/rect-L.json renders/final/hero-L.png 1.0,.975,.94
node scripts/build-media.mjs <shoots> <renders>
scripts/film/encode.sh <renders> [master-dir]
```

The two cuts tell the last shot differently. Wide, the name is already on the silk and
the camera backs away from it. Upright, the name is wider than the frame until the
camera is nearly home, so it is sewn in once all of it fits (checked down to 360x800).

`dstyle.png` and `by.png` are rasters of the existing wordmark's outlines; the
embroidery generator stitches across every stroke along its shortest chord.
