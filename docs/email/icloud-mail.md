# iCloud Mail — user setup

iCloud Mail does **not** use OAuth in this app. Users authenticate with their **iCloud email address** and an **Apple app-specific password**. There are **no** entries in `.env` for iCloud.

## Requirements

- An Apple ID with **iCloud Mail** enabled (an `@icloud.com`, `@me.com`, or `@mac.com` address, or a custom domain hosted on iCloud).
- **Two-factor authentication** enabled for the Apple ID (required to generate app-specific passwords).

## 1. Enable two-factor authentication

If it is not already on, sign in to [Apple ID account management](https://appleid.apple.com/) and enable **Two-Factor Authentication** under **Sign-In and Security**.

## 2. Generate an app-specific password

1. Sign in to [account.apple.com](https://account.apple.com/).
2. Go to **Sign-In and Security** → **App-Specific Passwords** (wording may vary slightly by region).
3. Select **Generate an app-specific password** (or **Generate a password**).
4. Enter a label (e.g. `Liberal Practice Manager`).
5. Copy the generated password (often shown as `xxxx-xxxx-xxxx-xxxx`). **You cannot view it again** after closing the dialog; if you lose it, revoke it and generate a new one.

Official reference: [Sign in to apps with your Apple Account using app-specific passwords](https://support.apple.com/HT204397).

## 3. Connect in the app

1. Open **Email Configuration**.
2. Choose **iCloud** as the provider.
3. Enter your **full iCloud email address** and paste the **app-specific password**.
4. Connect and use **Test connection** if available.

## Troubleshooting

- **Regular Apple ID password does not work** — Third-party apps must use an **app-specific** password, not your main Apple ID password.
- **Authentication failed** — Regenerate the app-specific password, ensure 2FA is on, and paste the new password without extra spaces.
- **SMTP host** — The app uses Apple’s documented SMTP settings (`smtp.mail.me.com`); no manual server fields are required in the UI.

## References

- [iCloud Mail server settings for other email client apps](https://support.apple.com/HT202304)
