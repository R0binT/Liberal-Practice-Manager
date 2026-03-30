# Gmail (Google) — developer setup

Liberal Practice Manager connects to Gmail using **OAuth 2.0** with a **Desktop** client. End users sign in in the browser; the app stores only a **refresh token** locally (encrypted). You must supply **`GOOGLE_CLIENT_ID`** and **`GOOGLE_CLIENT_SECRET`** in `.env` (see the [main README](../../README.md#environment-variables)).

## 1. Create a Google Cloud project

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project or select an existing one.

## 2. Enable the Gmail API

1. Go to **APIs & Services** → **Library**.
2. Search for **Gmail API** and click **Enable**.

## 3. Configure the OAuth consent screen

1. Go to **APIs & Services** → **OAuth consent screen**.
2. Choose **External** (unless you use Google Workspace and only internal users).
3. Fill in the required app name, user support email, and developer contact.
4. On **Scopes**, you can add scopes later; the app requests them at authorization time. The application uses:
   - `https://mail.google.com/` (Gmail / SMTP access)
   - `https://www.googleapis.com/auth/gmail.settings.basic` (optional: read send-as signature)
   - `email` (user email address)
5. If the app is in **Testing**, add **Test users** with the Google accounts that may connect. Move to **In production** when you are ready for broader use (may require verification for sensitive scopes).

## 4. Create OAuth client credentials

1. Go to **APIs & Services** → **Credentials**.
2. Click **Create credentials** → **OAuth client ID**.
3. If prompted, configure the **OAuth consent screen** first.
4. Application type: **Desktop app**.
5. Name it (e.g. `Liberal Practice Manager`).
6. Create and copy the **Client ID** and **Client secret**.

## 5. Put credentials in `.env`

At the repository root:

```bash
cp .env.example .env
```

Set:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
```

Do not commit `.env`. The Vite main build inlines these values (see `vite.main.config.ts`).

## 6. End-user flow

In **Email Configuration**, users choose **Gmail** and **Connect account**. The app opens Google’s consent page, receives the callback on `http://127.0.0.1:<port>/callback`, and exchanges the code for tokens. Desktop clients are allowed to use loopback redirect URIs without pre-registering each port in Google Cloud for the default desktop flow.

## Troubleshooting

- **“OAuth2 credentials are not configured”** — `.env` is missing or empty; rebuild after changing env vars.
- **“Access blocked” / consent** — Add the account as a **test user** while the consent screen is in Testing mode, or publish the app.
- **Signature not appearing** — Users may need to reconnect after scopes were updated; the app uses Gmail send-as settings when “Use my Gmail signature” is enabled.

## References

- [Google OAuth 2.0 for Desktop Apps](https://developers.google.com/identity/protocols/oauth2/native-app)
- [Gmail API](https://developers.google.com/gmail/api)
