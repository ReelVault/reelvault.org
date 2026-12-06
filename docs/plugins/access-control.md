---
title: Access control
description: Access policies — veto stream playback, downloads and subtitles before they start (e.g. parental controls, quotas).
outline: [2, 3]
---

# Access control

With the `accessPolicy` capability, a plugin can veto playback **before** a stream starts, and downloads and subtitle requests too. This is the hook for parental controls, watch-quota plugins, "homework first" locks, per-profile time windows, and so on.

```ts
await host.access.register({
  id: "bedtime-policy",
  beforeAccess(context) {
    if (isPastBedtime(context.profileId)) {
      return { allowed: false, code: "BEDTIME", message: "It's past bedtime." };
    }
    // return undefined → allowed
  },
});
```

## Policy shape

```ts
interface PluginAccessPolicy {
  id: string;
  beforeAccess(
    context: Readonly<PluginAccessContext>,
  ): PluginAccessDenial | undefined | Promise<PluginAccessDenial | undefined>;
}

interface PluginAccessContext {
  userId: string;
  profileId?: string;
  resource: "stream" | "download" | "subtitle";
  action: "play" | "download" | "read";
  mediaFileId?: string;
}

interface PluginAccessDenial {
  allowed: false;
  code: string;         // machine-readable — clients translate it
  message: string;      // human-readable fallback
}
```

Return `undefined` to allow. Return a denial to abort the request — the server refuses it and surfaces `code` to the client (clients translate the code into their own text; the `message` is for server logs), so use a stable, translatable `code` and a clear `message`.

The context says what is being requested:

| `resource` | `action` | Checked on |
|---|---|---|
| `stream` | `play` | a playback session's access check, when it starts and on the checks that follow |
| `download` | `download` | a download request |
| `subtitle` | `read` | a subtitle request for a media file |

Core checks run first (the profile's playback and download blocks, and the rating ceiling), so a policy is only asked about requests the profile is already allowed to make. Every registered policy is asked for every resource, so a policy that should gate only playback must check `context.resource === "stream"` before it denies.

All registered policies run; **the first denial wins**. Keep policies fast and side-effect-free — they sit on the hot path of every play request. If you need bookkeeping (quotas, "watched minutes today"), persist it in [`host.storage`](/plugins/host-api#hoststorage) from playback lifecycle events instead of writing during `beforeAccess`.

## Testing

The [testing host](/sdk/testing) evaluates your policies the same way production does:

```ts
const denial = await host.checkAccess({ userId: "u1", resource: "stream", action: "play", mediaFileId: "mf-1" });
expect(denial?.code).toBe("BEDTIME");
```
