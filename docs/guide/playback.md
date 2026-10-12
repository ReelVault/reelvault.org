---
title: Playback & quality
description: How ReelVault streams your files, and the settings for quality, subtitles, resume and the player.
outline: [2, 3]
---

# Playback & quality

::: tip In short
Press play. ReelVault picks the lightest way to stream your file. You can tune quality, subtitles and resume in **Settings → Playback**.
:::

## How a file plays

- **Direct play.** If your device can play the file as it is, ReelVault sends it untouched. This is the fastest option and loses no quality.
- **Conversion.** If your device cannot play the file, the server converts it while it streams. See [Transcoding](/guide/transcoding).

You never choose between the two. The server does. The settings below limit quality when you need it to.

## Settings → Playback

These settings belong to your profile.

| Setting | Options | Example |
|---|---|---|
| Subtitle language | Any language | `en` |
| Fallback subtitle languages | An ordered list | `en`, then `de` |
| Maximum stream bitrate | No limit, 1.5, 4, 8 Mb/s | 4 Mb/s on a slow Wi-Fi |
| HDR | Pass through, or always convert to SDR | SDR for a TV without HDR |
| Rewind on resume | 5 to 30 seconds, or off | 10 seconds |
| Watchlist: remove watched titles | On or off | On |

**Fallback subtitle languages.** When your subtitle language has no subtitles for a title, the next language in the list is used. For example, with `en` and then `de`, a German subtitle plays if there is no English one. Set a default for new profiles in **Settings → Profiles** (admins only).

**Remove watched titles.** A movie leaves your watchlist when you finish it. A series leaves when you finish every episode.

::: tip Lower quality for a slow connection
Set the maximum bitrate to 4 Mb/s for a single profile. The lowest of the profile's limit and the server's per-stream limit applies.
:::

## In the player

- **Speed.** Use the speed slider, or the `<` and `>` keys. Speeds go up to 3×.
- **Sleep timer.** The moon button pauses playback after 15, 30, 45 or 60 minutes, or at the end of the episode. The timer is cleared when you leave the player.
- **Skip buttons.** When a file has intro, credits or recap markers, a skip button appears. It stays hidden while the video is buffering.
- **Next episode.** The next-episode button appears on phones as well.
- **Statistics.** Opens an overlay with details of the stream, which is useful when you report a problem.

<Screenshot
  caption="Player statistics"
  hint="Stream details for the current playback."
  src="/screenshots/player-statistics.png"
  alt="The player with the statistics overlay open"
/>

## Subtitles

- Subtitle files next to the video are picked up automatically. See [Naming your media](/guide/naming-your-media#subtitles).
- The subtitle list has a **Preferred languages only** switch. It shows only your subtitle language and fallback languages.
- Picture-based subtitles inside a file, such as PGS or VobSub, cannot be shown as text, so they are not offered.

## When playback fails

On the error screen, use **Copy diagnostics**. It copies the page, the time, your browser and the title ID, without stream addresses or tokens. Send that when you report a problem.

If the video stops or buffers often, read [Transcoding](/guide/transcoding) and [Troubleshooting](/guide/troubleshooting).

## Next steps

- [Transcoding & hardware](/guide/transcoding): how the server converts video.
- [Users & profiles](/guide/users-and-profiles): profiles keep their own preferences.
