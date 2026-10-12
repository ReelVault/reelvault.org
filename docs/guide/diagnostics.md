---
title: Diagnostics & logs
description: Read the server logs, download them for a bug report, check resource use and export the audit log.
outline: [2, 3]
---

# Diagnostics & logs

::: tip In short
When something goes wrong, open **Admin → Logs**, filter for the problem and download the logs. Attach them to your bug report.
:::

## Logs

Open **Admin → Logs**. Choose a log file, then narrow it down with:

- **Module.** Show only one part of the server, such as scanning or streaming.
- **Hide text.** Drop lines that contain some text. Useful for noisy messages.
- **From and To.** Show only a time range. The time filters apply to structured log lines. Plain text lines, such as ffmpeg output, have no timestamp, so they are hidden while a time range is set.

**Download all** saves every log file, including rotated and ffmpeg logs, as one zip. Use it for a bug report.

::: warning Large log files
Search and pagination cover only the last few megabytes of a very large file. The page says so. Use **Download all** to see everything.
:::

### How much detail

Log detail is set by `LOG_LEVEL` before the start, or by the `system.logs.level` setting while the server runs:

| Level | Use it for |
|---|---|
| `info` | Default. Normal operation and warnings |
| `debug` | Investigating a problem. Adds tracing and file watcher events |
| `trace` | The most detail. Only for a developer who asks for it |

`debug` uses more processor time and disk writes. Switch back to `info` when you are done.

## Playback sessions

In the live activity panel, each stream has a **Log** button. It downloads the stream's ffmpeg logs as a zip, with a `timeline.json` file that shows each run, when it started, when it ended and its exit code. Include this zip when a video stops or buffers.

## Resource use

Open **Admin → Resources**. Choose a window of 1 hour, 6 hours, 24 hours or 7 days to see processor, memory and disk use over that time. Exporting saves every sample of the window as CSV or JSON.

<Screenshot
  caption="Admin → Resources"
  hint="Processor, memory and disk use over time."
  src="/screenshots/admin-system-resources.png"
  alt="The Admin system resources page"
/>

## Audit log

Open **Admin → Audit** to see who changed what, and when.

- **Search** matches a resource ID or a summary.
- **Filters** narrow the list by resource type and by administrator.
- **Export** saves the entries that match your filters, as CSV or JSON Lines. An export is limited to 10,000 entries. A bigger export is refused, so narrow the filters.

## Report a playback problem

On the error screen of the player, use **Copy diagnostics**. It copies the page, the time, your browser and the title ID, without stream addresses or tokens.

## Next steps

- [Troubleshooting](/guide/troubleshooting): common problems and what to check.
- [Background jobs](/guide/tasks-and-workers): when scans or previews get stuck.
