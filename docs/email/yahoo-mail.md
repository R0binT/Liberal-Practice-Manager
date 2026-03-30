# Yahoo Mail — user setup

Yahoo Mail is connected with your **Yahoo email address** and an **app password** (or equivalent “mail” password generated in Yahoo account security). There are **no** Yahoo keys in `.env` for this app.

## 1. Turn on two-step verification (if required)

Yahoo often requires **two-step verification** before you can create app passwords.

1. Sign in to [Yahoo Account Security](https://login.yahoo.com/account/security).
2. Enable **Two-step verification** if it is not already enabled.

## 2. Generate an app password

Exact labels vary; look for options such as:

- **Generate app password**, or  
- **Other app** / **Mail** when adding a non-Yahoo app.

Follow Yahoo’s prompts to create a password for a **desktop mail app**, then copy it.

If you do not see app passwords, confirm two-step verification is active and review [Yahoo’s help for third-party mail clients](https://help.yahoo.com/kb/generate-manage-third-party-passwords-sln15241.html) (search Yahoo Help for “app password” if the article URL changes).

## 3. Connect in the app

1. Open **Email Configuration**.
2. Choose **Yahoo** as the provider.
3. Enter your **full Yahoo email address** (e.g. `name@yahoo.com`).
4. Paste the **app password** (not your normal Yahoo login password).
5. Connect and test the connection.

## Troubleshooting

- **Login fails with normal password** — Use the **generated app password**, not your account password.
- **AOL accounts** — If you use an AOL address, select **AOL** in the app and see [AOL Mail setup](aol-mail.md); flows are similar but branding differs.

## References

- Yahoo Help: search for **“third-party passwords”** or **“app password”** on [help.yahoo.com](https://help.yahoo.com/).
