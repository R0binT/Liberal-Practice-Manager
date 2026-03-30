# AOL Mail — user setup

AOL Mail uses the same general pattern as Yahoo (Yahoo Inc. ecosystem): connect with your **AOL email address** and an **app password** generated in account security. There are **no** AOL-related keys in `.env`.

## 1. Enable account security features

1. Sign in to [AOL Account Security](https://login.aol.com/account/security) (or the AOL / Yahoo account security page you are redirected to).
2. Enable **two-step verification** if the site requires it before creating app passwords.

## 2. Generate an app password

Look for **App passwords**, **Generate app password**, or **Other app** in the mail / security settings. Create a password for use with a **desktop email application**, then copy it.

If the option is missing, complete two-step verification first and consult AOL Help for **third-party** or **app** passwords.

## 3. Connect in the app

1. Open **Email Configuration**.
2. Choose **AOL** as the provider.
3. Enter your **full AOL email address** (e.g. `name@aol.com`).
4. Paste the **app password**.
5. Connect and test the connection.

## Troubleshooting

- **Normal AOL password rejected** — Use the **app-specific** mail password, not your web login password.
- **Yahoo vs AOL** — `@yahoo.com` addresses should use the **Yahoo** provider in the app; `@aol.com` uses **AOL**.

## References

- AOL Help: search for **app password** or **third-party mail** on [help.aol.com](https://help.aol.com/).
