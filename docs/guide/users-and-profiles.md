---
title: Users & profiles
description: Accounts for everyone in the household, profiles for each viewer, PINs, 2FA and lost passwords.
outline: [2, 3]
---

# Users & profiles

::: tip In short
An **account** is a login. A **profile** is a viewer inside an account, with its own progress, watchlist and preferences. One account can have several profiles.
:::

<Screenshot
  caption="Create a profile"
  hint="Name, avatar and an optional PIN."
  src="/screenshots/profile-create.png"
  alt="The create profile page with a name field, avatar and PIN fields"
/>

## Accounts and roles

| Role | Can do |
|---|---|
| **Admin** | Everything, including libraries, plugins, settings and other accounts |
| **User** | Watch, manage their own profiles and preferences, and use their own downloads |

An admin can also **block** an account. A blocked account cannot sign in until it is unblocked.

## Who can create accounts

Self-registration is **off** by default. Only the administrator can create accounts, until an admin turns on registration in **Settings → System** (the `auth.allowRegistration` setting).

## Profiles

1. On the profile picker, choose **Add profile**.
2. Enter a name and pick an avatar.
3. Optional: copy the preferences of another profile, or set a PIN.

Switch profiles from the profile picker. Each profile has its own:

- continue-watching list and watch history
- watchlist
- playback preferences, such as subtitles and quality ([Playback](/guide/playback))

### PIN

A PIN stops other people from opening a profile.

If you enter a wrong PIN, ReelVault shows how many attempts are left.

After 10 wrong PINs within 15 minutes, the profile is locked until the time window passes or the correct PIN is entered. Missing PINs are not counted.

## Quick connect

Use quick connect to sign in on a TV or another device that has no keyboard. The device shows a short code. Enter the code on a device where you are already signed in. Codes expire, so ask for a new one if yours has.

## Two-factor authentication

Each user can turn on 2FA in **Settings**. Keep the backup codes somewhere safe. **Settings** also shows how many backup codes remain, and lets you regenerate them.

An admin can require 2FA for all accounts with `auth.enforceTwoFactor`. This setting cannot be turned on until at least one admin has 2FA enabled, so you cannot lock everyone out.

## Lost password

The server has no email, so a password cannot be reset from the web app. An administrator with access to the server can reset it from the command line:

```bash
bun run admin:reset-password alex@example.com
```

Without `--password`, the command generates a password and prints it once. Add `--disable-2fa` if the authenticator app is lost too. All sessions of that user are signed out.

::: info Run it from the server source
These commands use Bun and the server source. See [Run from source](/guide/from-source) for how to get it.
:::

If 2FA is enforced and nobody can sign in to switch it off, use the offline command:

```bash
bun run admin:two-factor-enforcement off
```

Restart the server afterwards.

## Devices and sessions

The **Devices** page lists where your account is signed in. Changing your password signs out every other device.

## Next steps

- [Playback](/guide/playback): preferences that each profile keeps.
- [Troubleshooting](/guide/troubleshooting): when sign-in fails.
