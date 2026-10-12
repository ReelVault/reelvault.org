---
title: Adding your media
description: Point ReelVault at your movie and TV folders, scan them and fix what the scan cannot match.
outline: [2, 3]
---

# Adding your media

::: tip In short
A **library** is one or more folders of one type: movies or TV shows. Create it in **Admin → Libraries**, then press **Scan library**. Titles appear as the scan finds them.
:::

Make one library for movies and one for TV shows. ReelVault reads them differently, so keep them apart.

<Screenshot
  caption="Admin → Libraries"
  hint="Each library card has a Scan library button, Files and Edit."
  src="/screenshots/admin-libraries.png"
  alt="The Admin Libraries page with a Movies and a Series library card"
/>

## Create a library

1. Choose **Add library**, give it a name and pick a type: **Movies** or **TV shows**.
2. Add one or more source folders. A network drive works, as long as the server can read it.
3. Optional: choose the metadata language and the order of metadata providers.
4. Save, then press **Scan library**.

```text
Library: Movies
  /srv/media/movies
  /mnt/nas/films-2000s
```

::: warning Posters and descriptions need a metadata plugin
ReelVault finds your files without a plugin, but it fills in posters and descriptions only through a metadata provider. Install TMDB or OMDb first. See [Artwork & descriptions](/guide/metadata).
:::

## Name your files

Good file names matter more than anything else. A title and a year for movies, and `S01E01` for episodes, is enough. See [Naming your media](/guide/naming-your-media).

## Scan progress

While a scan runs, its library card shows the progress as a percentage. The percentage appears once the scan starts passing files to its queues. Before that, the button says the scan is queued.

## Needs attention

Some files cannot be matched: the name is unclear, the type is wrong, or no provider knows the title. These files appear under **Needs attention** on the library card.

On the findings page, for each file you can:

- **Find candidates.** ReelVault searches your metadata providers for the title in the file name. The search runs only when you press the button.
- **Ignore** a file you do not want. It stays off the list, even after later scans.
- **Restore** an ignored file from the **Ignored** tab.

After you rename or move files, press **Scan library** again.

## Automatic scans

With the automatic watcher on, ReelVault notices new files without a manual scan. You can turn it on or off in the admin settings, under the `scanning.autoWatcherEnabled` key.

## Advanced: write metadata next to your files

::: warning For administrators
Most people can skip this section. Use it only when another media server, such as Kodi or Jellyfin, needs to read the same metadata.
:::

By default, ReelVault keeps all metadata in its own database, and your media folders are never written to. Each library also has a **sidecar format**, which decides the names of the metadata files ReelVault reads and writes:

| Format | File names |
|---|---|
| `reelvault` (default) | `movie.reelvault.nfo`, `tvshow.reelvault.nfo` |
| `kodi` | `movie.nfo`, `tvshow.nfo`, `seasonNN.nfo` |

Writing metadata files means writing into your media folders. Keep the folders read-only if you do not want that.

ReelVault also reads existing `.nfo` files next to your media when it scans them.

## Next steps

- [Naming your media](/guide/naming-your-media): the patterns that match best.
- [Artwork & descriptions](/guide/metadata): fix a wrong match.
- [Background jobs](/guide/tasks-and-workers): see what a scan is doing.
