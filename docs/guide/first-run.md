---
title: First-run setup
description: Create the administrator account, add your first profile and turn on two-factor authentication.
outline: [2, 3]
---

# First-run setup

::: tip In short
Open the server in a browser. The setup wizard asks for an administrator name, an email address and a password of at least 8 characters.
:::

A new server has no accounts. Open http://localhost:3030 and the setup wizard appears.

<Screenshot
  caption="The setup wizard"
  hint="Name, email and password for the administrator."
  ratio="4 / 3"
  src="/screenshots/setup-wizard.png"
  alt="The setup wizard with fields for the administrator name, email address and password"
/>

## 1. Create the administrator

1. Enter a name, an email address and a password.
2. Confirm. You are signed in as the administrator.

The wizard runs only on a new server. Remember your password. The server has no email, so a lost password needs the [offline reset](/guide/users-and-profiles#lost-password).

::: warning Exposing a new server to the internet?
Turn on a setup token before you do. Anyone who reaches a new server first could otherwise create the administrator account.

Set this in your installer's settings file, or in Docker's `environment:` section:

```bash
SETUP_TOKEN_ENABLED=true
```

With the token on, the wizard asks for it as its first step. The server writes the token to its log once, at startup. Find it with `docker compose logs` (Docker) or `journalctl --user -u reelvault` (Linux installer).
:::

## 2. Add your first profile

Profiles are separate viewing identities inside one account. Each profile has its own progress, watchlist and preferences.

1. On the profile picker, choose **Add profile**.
2. Enter a name and pick an avatar.
3. Optional: set a PIN to lock the profile.

Switch profiles from the profile picker. See [Users & profiles](/guide/users-and-profiles) for details.

## 3. Turn on two-factor authentication

Two-factor authentication (2FA) asks for a code from an authenticator app, in addition to your password.

1. Open **Settings** and choose **Enable 2FA** in the two-factor section.
2. Add the account to your authenticator app and enter the code it shows.
3. Save the backup codes somewhere safe. Each one signs you in once if you lose your phone.
4. Press **Finish**. The codes stay on screen until you do.

## 4. Add your media

Go to [Adding your media](/guide/libraries) and point ReelVault at your movie and TV folders. For posters and descriptions, install a metadata provider. See [Artwork & descriptions](/guide/metadata).

## Next steps

- [Adding your media](/guide/libraries)
- [Web app](/guide/website): connect more devices.
- [Plugins](/guide/plugins): install TMDB or OMDb for metadata.
