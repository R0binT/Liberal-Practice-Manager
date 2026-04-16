# Microsoft (Outlook / Microsoft 365) — developer setup

The app uses **OAuth 2.0** with a **confidential client** (client ID + client secret) to obtain tokens for **SMTP** (`SMTP.Send`). You must set **`MICROSOFT_CLIENT_ID`** and **`MICROSOFT_CLIENT_SECRET`** in `.env` (see the [main README](../../README.md#environment-variables)).

Scopes requested by the application (see `apps/desktop/src/main/adapters/email/oauth2.ts`):

- `offline_access`
- `openid`
- `email`
- `profile`
- `https://outlook.office.com/SMTP.Send`

## 1. Register an application in Microsoft Entra ID

1. Open the [Microsoft Entra admin center](https://entra.microsoft.com/) (or [Azure Portal](https://portal.azure.com/) → **Microsoft Entra ID**).
2. Go to **Identity** → **Applications** → **App registrations** → **New registration**.
3. **Name:** e.g. `Liberal Practice Manager`.
4. **Supported account types:** choose who can sign in (e.g. “Accounts in any organizational directory and personal Microsoft accounts” for Outlook.com + many work accounts).
5. **Redirect URI:** leave blank for now or add **Public client / native** if you prefer; the app uses a **Web**-style redirect on loopback (see below).
6. Click **Register**.

Copy **Application (client) ID** — this is **`MICROSOFT_CLIENT_ID`**.

## 2. Create a client secret

1. Open your app registration → **Certificates & secrets**.
2. **Client secrets** → **New client secret**, choose an expiry, add a description.
3. Copy the **Value** immediately — this is **`MICROSOFT_CLIENT_SECRET`** (it will not be shown again).

## 3. Redirect URI (loopback)

The Electron app starts a local HTTP server on a **random port** and uses a redirect URI like:

`http://127.0.0.1:<port>/callback`

1. Go to **Authentication**.
2. Under **Platform configurations**, add **Web** (or **Mobile and desktop applications**, depending on what Entra offers for your tenant).
3. Add a **Redirect URI** that matches how you test. Because the port is dynamic, you may need to:
   - Add **`http://127.0.0.1`** or **`http://localhost`** if your tenant allows a loopback URI without a fixed port, **or**
   - Register several URIs with fixed ports for testing, **or**
   - Follow current [Microsoft Entra redirect URI documentation](https://learn.microsoft.com/en-us/entra/identity-platform/reply-url) for native / desktop apps.

If authorization fails with **redirect_uri mismatch**, copy the exact `redirect_uri` from the failing request (or browser error) and register that URI in Entra.

## 4. API permissions

1. Go to **API permissions** → **Add a permission**.
2. **APIs my organization uses** → search for **Office 365 Exchange Online** (or add permissions that expose `SMTP.Send`).
3. Add **Delegated** permissions as required for SMTP OAuth for your scenario. The scope string used in code is `https://outlook.office.com/SMTP.Send` — ensure the corresponding permission exists and is granted (admin consent may be required for work tenants).

Exact permission names in the portal can vary; align with [Authenticate an IMAP, POP or SMTP connection using OAuth](https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth).

## 5. Put credentials in `.env`

```env
MICROSOFT_CLIENT_ID=your-application-id
MICROSOFT_CLIENT_SECRET=your-client-secret-value
```

The main bundle reads `process.env` for Microsoft. If **`MICROSOFT_*` are empty in packaged builds**, add them to the `define` block in `vite.main.config.ts` the same way as `GOOGLE_*`, or ensure the build environment exports these variables.

## 6. End-user flow

Users choose **Microsoft (Outlook)** in Email Configuration and connect; they sign in with their Microsoft account and consent to the requested permissions.

## Troubleshooting

- **Empty or missing Microsoft credentials after build** — Ensure `.env` is loaded when running `npm run make` / package scripts, or inline `MICROSOFT_*` in `vite.main.config.ts`.
- **Redirect URI errors** — Register the exact loopback URI your build uses (including port if fixed).
- **Insufficient privileges / consent** — Tenant admins may need to grant admin consent for delegated permissions.

## References

- [Microsoft identity platform and OAuth 2.0 authorization code flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow)
- [SMTP OAuth for Exchange Online](https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth)
