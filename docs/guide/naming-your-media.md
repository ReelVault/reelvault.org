---
title: Naming your media
description: How to name movies and episodes so ReelVault matches them on the first scan.
outline: [2, 3]
---

# Naming your media

::: tip In short
Put the **year** after a movie's title, and use **S01E01** for episodes. Those two habits fix most match problems.
:::

ReelVault reads each folder and file name, then searches your metadata providers. It never renames your files.

## Movies

```text
Movies/
├── The Matrix (1999)/
│   └── The Matrix (1999).mkv
├── Arrival (2016).mp4
└── Spirited Away (2001)/
    └── Spirited Away (2001).mkv
```

- The year in brackets tells apart a remake and the original, or two films with the same title.
- Common tags such as `1080p`, `BluRay` or `x265` are ignored, so you can keep them.
- Dots instead of spaces work too: `The.Matrix.1999.mkv`.
- To point at an exact title, add its ID in brackets: `Heat (1995) [tmdbid-949].mkv`. IMDb IDs work too: `{imdb-tt0113277}`.

## TV shows

```text
TV/
├── Breaking Bad/
│   ├── Season 01/
│   │   ├── Breaking Bad S01E01.mkv
│   │   └── Breaking Bad S01E02.mkv
│   └── Season 02/
│       └── Breaking Bad S02E01.mkv
└── Battlestar Galactica (2003)/
    └── Season 01/
        └── Battlestar Galactica S01E01.mkv
```

- `S01E01`, `s01e01` and `1x01` all work.
- Keep the series name in the file name too. The file still matches when it is moved out of its folder.
- Add the year to the series folder when two shows share a name.
- Put specials in a `Specials` folder, or in `Season 00`.

### Two or more episodes in one file

```text
Show S01E01-E03.mkv     # episodes 1 to 3
Show 1x01-03.mkv        # the same, in the other style
```

Each episode gets its own entry, and watch progress is kept per episode.

## Several versions of one title

Put each version in its own file, and give the files different names so you can tell them apart:

```text
The Matrix (1999) - 1080p.mkv
The Matrix (1999) - 2160p HDR.mkv
```

ReelVault keeps every version of a movie under one title.

## Subtitles

A subtitle file with the same name as the video, plus a language code, is picked up automatically:

```text
The Matrix (1999).mkv
The Matrix (1999).en.srt
The Matrix (1999).pl.srt
The Matrix (1999).en.forced.srt
```

- Supported formats: `.srt`, `.ass` and `.ssa`.
- Flags such as `forced`, `default`, `sdh`, `cc` and `hi` are recognized.

## Files that are skipped

- Files and folders whose names start with a dot, such as `.DS_Store` or a hidden folder, are always ignored.
- A file named `sample.mkv` (or any extension) is ignored as a sample.

## Common problems

| Problem | Fix |
|---|---|
| A remake matched the original | Add the year: `Total Recall (2012)`. |
| Episodes are not recognized | Use `S01E01`, and keep the series name in the file name. |
| A movie sits in a TV library | Each library has one type. Move the file to a library of the right type. |
| The file is in **Needs attention** | Rename it with the year or episode code, then scan again. |

If a title still matches wrongly, fix it in the app. See [Artwork & descriptions](/guide/metadata).

## Next steps

- [Adding your media](/guide/libraries): create libraries and scan them.
- [Artwork & descriptions](/guide/metadata): fix a match.
- [Troubleshooting](/guide/troubleshooting): when a file does not appear at all.
