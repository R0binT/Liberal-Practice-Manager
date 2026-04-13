# Liberal Practice Manager — User Guide

**For practitioners and administrative staff**

This guide describes **Liberal Practice Manager**, a desktop application for running an independent (“liberal”) medical or paramedical practice: patients, appointments, billing (invoices), quotes, PDF documents, optional email sending, backups, and GDPR-related tools.

| | |
| --- | --- |
| **Document purpose** | Day-to-day use of the software |
| **Typical users** | Solo practitioner or a small team sharing one computer profile |
| **Support** | Contact **[your vendor or support channel]** for installation, licensing, and account issues |

---

## 1. What the application does

Liberal Practice Manager helps you:

- **Register and manage patients** (contact details, notes, identifiers used in your country such as social security number where applicable).
- **Plan and track appointments** (date, duration, price, payment status) in a **list** or **calendar** view.
- **Produce invoices** from selected appointments, generate **PDF** invoices, and track payment information.
- **Create quotes** (estimates) with PDF output.
- **Store your professional profile** (name, address, identifiers such as **SIRET** / **ADELI** in France, signature image for PDFs).
- **Optional (Pro):** send documents by **email**, use **Email & calendar sync** settings, import from **Doctolib** exports, and open advanced history and analytics screens.
- **Protect access** with an application password and optional automatic lock.
- **Back up and restore** your local data.
- **Support GDPR-style compliance** with audit logging, export, erasure, retention, and records such as DPIA/ROPA where you maintain them in the app.

**Important:** Your data is stored **on the computer** where the app runs (a local database). It is **not** a cloud-hosted medical record by default. Keep backups and device security in line with your professional obligations.

In practical terms, think of the app as your daily workspace:

- Start with the **patient record**.
- Register or review **appointments**.
- Convert completed sessions into **invoices**.
- Track financial history and optional integrations depending on license.
- Keep your profile, security settings, and backups up to date.

---

## 2. First launch

### 2.1 Open the application

Launch **Liberal Practice Manager** from the Start menu, desktop shortcut, or Applications folder (macOS).

At startup, wait until the workspace is fully loaded before beginning data entry. If you changed machines recently, verify that your expected data is present before creating new records.

### 2.2 Application lock (security)

![Unlock screen — enter your application password to continue](./user-guide/screenshots/ug-07-unlock-screen.png)

On first use you may be asked to define an **application password** (sometimes called a master password). This helps protect access to patient and billing data on this device.

- **Choose a strong password** and store it safely. Losing it may require vendor-assisted recovery procedures, depending on how your deployment was set up.
- **Optional:** configure **automatic lock** after a period of inactivity (see **Security** and **Settings**).
- **Optional (where supported):** unlock using the **operating system** (e.g. Windows Hello) instead of typing the password every time.

### 2.3 Practitioner profile (“My profile”)

Complete **My profile** so invoices and quotes show correct **professional identity**, **address**, **contact details**, **professional identifiers** (e.g. SIRET, ADELI), and optionally a **signature image** (PNG, JPG, or GIF). Save when finished.

This step is important because your PDFs reuse this profile information automatically. If your profile is incomplete, your invoice and quote outputs can become non-compliant or inconsistent.

---

## 3. Main navigation

The sidebar is organized into groups:

| Group | What it contains |
| --- | --- |
| **Patients & appointments** | **Patients**, **Appointments** |
| **Invoices** | **Billing**, **Invoice history**, **Monthly revenue** |
| **Quotes** | **Quotes**, **Quotes history** |
| **Settings** | **My profile**, **Email & calendar sync**, **Settings**, **Security**, **Backup and restore** (wording may match your language) |
| **Privacy & compliance** | **GDPR** |

Use the menu entries to switch screens. Some entries show a **Pro** indicator if your license does not include them (see section 12).

Recommendation for daily use:

1. Open **Patients** to find or create the patient.
2. Use **Appointments** to register sessions.
3. Use **Billing** to generate invoices from those sessions.
4. Use **Settings/Security/Backup** at the end of day or week for maintenance.

![Main window — sidebar groups and sample Patients view](./user-guide/screenshots/ug-01-main-navigation.png)

---

## 4. Patients

### 4.1 Patient list

![Patients list — search, sort, and table of records](./user-guide/screenshots/ug-02-patients-list.png)

- Open **Patients**.
- Use **search** to find patients by name, phone, email, city, etc.
- Sort the list (e.g. by name or creation date) using the sort options offered on screen.
- **New patient:** create a record with the fields your practice needs (name, date of birth, address, phone, email, notes, social security number if you capture it, etc.).
- **Edit** or **delete** a patient from the patient detail or list actions as shown in the interface. Deletion may be irreversible; confirm you have no legal duty to retain the record before deleting.

Good practice:

- Search before creating a new record to reduce duplicates.
- Fill at least core identity and contact fields on first entry.
- Keep notes factual and professional; avoid sensitive details that are not needed for care or billing.

### 4.2 Patient details

- Open a patient to see **details** and related **appointments**.
- Add or manage appointments from the patient context where the UI provides shortcuts.

Use the patient detail page as your single source of truth for that person. If information changes (phone, address, payer details), update it immediately so future documents stay correct.

### 4.3 Duplicate patients

**Settings** can include tools to **merge** duplicate patient records when the same person was entered twice. Follow on-screen prompts and confirm matches carefully.

---

## 5. Appointments

### 5.1 List and calendar

![Appointments — calendar month view and filters](./user-guide/screenshots/ug-03-appointments-calendar.png)

*Figure: calendar view with month grid and filters. Switch to **List** in the app when you prefer a chronological table.*

- Open **Appointments**.
- Switch between **List** and **Calendar** views if both are available.
- **Filter** by patient and date range when you need a subset of sessions.

### 5.2 Creating and editing

- Create an appointment by choosing a **patient**, **date and time**, **duration**, **price**, and optional **notes**.
- Update **payment status** when the patient pays or when billing status changes.

Appointments are the basis for **billing sessions** used when you build invoices.

To avoid billing inconsistencies, review each appointment’s date, duration, and amount before invoice generation. Small errors here propagate into financial documents.

---

## 6. Billing (invoices)

![Billing — choose a patient and sessions, then create the invoice / PDF](./user-guide/screenshots/ug-04-billing.png)

*Figure: billing workflow — patient selection, sessions with amounts, and actions to generate or save the invoice.*

### 6.1 Creating an invoice

1. Open **Billing**.
2. Select a **patient**.
3. Select the **appointments / sessions** to include (only eligible, non-conflicting sessions are billable; the app will indicate sessions already linked to invoices where applicable).
4. Review totals, dates, and wording.
5. Generate or save the **invoice** and **PDF** as guided on screen.

Before finalizing, perform a quick verification:

- Correct patient identity
- Correct session count and dates
- Correct totals and payment status
- Correct practitioner footer/signature

### 6.2 After saving

- You may **open the PDF** or save it to a folder you use for accounting.
- **Pro:** If **email** integration is enabled for your license, you may be offered to **send the invoice by email** after saving. Without Pro integration entitlement, use your usual email client and attach the PDF manually.

If your organization has a naming convention for exported files, apply it consistently (for example by date and patient initials) to simplify future retrieval and audits.

### 6.3 Invoice history (Pro)

![Invoice history — list and actions on past invoices](./user-guide/screenshots/ug-13-invoice-history.png)

*Figure: invoice history (Pro). With a Free license this entry is disabled in the sidebar.*

**Invoice history** lists past invoices, supports viewing details, **regenerating** or **resaving** PDFs where the app allows it, updating **paid / unpaid** status, and **payment method** where configured. **Free** licenses typically **cannot open this screen** (it is marked Pro). If you use Free, keep **PDF copies** (and backups) in your own folder structure so you can retrieve past invoices without the in-app history.

---

## 7. Monthly revenue (Pro)

![Monthly revenue — summary by month](./user-guide/screenshots/ug-10-monthly-revenue.png)

*Figure: monthly revenue (Pro).*

**Monthly revenue** summarizes revenue by month. This screen is **Pro**-gated in the product’s default license enforcement.

Use this screen for operational follow-up (cashflow trend, month-to-month comparison), not as a replacement for your accounting system or legal declarations.

---

## 8. Quotes

### 8.1 Creating a quote

![Quotes — build a quote and export PDF](./user-guide/screenshots/ug-09-quotes.png)

*Figure: quotes workflow (similar patterns to Billing).*

The **Quotes** screen follows the same general idea as **Billing**: choose a patient (if applicable), add lines or sessions, then generate a **PDF**.

- Open **Quotes**.
- Build the quote similarly to an invoice workflow (patient, lines or sessions, totals).
- Generate the **PDF** and store or print it as needed.
- **Pro:** **Send by email** may be available after save, same principle as billing.

When preparing quotes, keep wording clear and durations explicit so the patient can easily understand the scope and expected amounts.

### 8.2 Quotes history (Pro)

![Quotes history](./user-guide/screenshots/ug-12-quotes-history.png)

*Figure: quotes history (Pro).*

**Quotes history** is **Pro**-gated. Use it to find and reopen past quotes when your license includes it. On **Free**, store **PDF copies** of quotes locally if you need to retrieve them later.

---

## 9. My profile (practitioner)

![Practitioner information — identity, identifiers, and signature](./user-guide/screenshots/ug-05-practitioner-profile.png)

*Figure: practitioner (profile) form used on invoices and quotes.*

Keep **My profile** up to date whenever your address, identifiers, phone, or professional title change. The **signature image** is shown on PDFs; use a clear scan or image on a white background for best results.

Re-check this section after any administrative change (new office address, new registration identifier, branding update, etc.).

---

## 10. Email & calendar sync (Pro)

![Email and calendar sync — account configuration](./user-guide/screenshots/ug-11-email-config.png)

*Figure: email / calendar sync settings (Pro).*

The **Email & calendar sync** screen is available with a **Pro** license that includes the relevant entitlement.

- Use it to **configure mail accounts** supported by your deployment (Gmail, Microsoft, or providers that use app passwords).
- Follow **vendor documentation** for OAuth or app-password setup; do not share passwords in unsecured channels.

**Note:** Some **cloud sync** options may appear in development builds but not yet be available in production. Rely on **backup/export** until your vendor confirms server sync is released for you.

If email delivery fails, first validate account settings and provider security policy before changing document workflows.

---

## 11. Free vs Pro (feature overview)

Enforcement depends on your **license**. The product distinguishes at least **Free** and **Pro**. The following matches the application’s default gating logic:

| Area | Free (typical) | Pro (typical) |
| --- | --- | --- |
| **Patients** | Full access | Full access |
| **Appointments** | Full access | Full access |
| **Billing (create invoices, PDF)** | Available | Available |
| **Invoice history** | Not included (screen locked) | Included |
| **Monthly revenue** | Not included | Included |
| **Quotes (create, PDF)** | Available | Available |
| **Quotes history** | Not included | Included |
| **Email & calendar sync** screen | Not included | Included |
| **Send invoice/quote by email** from billing flows | Requires Pro integration entitlement | When configured |
| **Doctolib import** (patients / appointments from export) | Not included | Included when enabled |

If a menu item is **disabled** or shows **Pro**, upgrade or contact your vendor.

**License activation** is usually done under **Settings** (license key or email flow, depending on your vendor’s process).

---

## 12. Settings

![Settings — language, appearance, session lock, license, import/export](./user-guide/screenshots/ug-06-settings.png)

*Figure: typical Settings areas; exact sections depend on version and license.*

Common options under **Settings** include:

- **Language:** French or English (other languages only if your vendor added them).
- **Appearance:** light or dark theme.
- **Session idle lock:** minutes of inactivity before the app locks.
- **Data export / import (JSON):** full or partial data transfer between machines or for migration. Treat exports as **sensitive**; encrypt any copy you store or send.
- **Patient merge** and related maintenance tools.
- **Doctolib import** (Pro): import patients and/or appointments from CSV exports, with matching and merge prompts as implemented.

Treat Settings as your administration center. Review it regularly (for example monthly) to ensure language, lock policy, and import/export practices still match your team’s process.

---

## 13. Security

![Security — app password, idle lock, OS unlock](./user-guide/screenshots/ug-14-security.png)

*Figure: security preferences.*

Use **Security** to:

- Review or change **application password** policies as offered.
- Enable or adjust **automatic lock** after idle time.
- Enable **OS-assisted unlock** where the platform supports it.

If you forget your password, contact **[your vendor]**; recovery options depend on how the app was deployed.

Security checklist:

- Enable idle lock on shared devices.
- Keep OS updates current.
- Restrict physical access to the workstation.
- Never share unlock credentials in plain text messaging.

---

## 14. Backup and restore

![Backup and restore](./user-guide/screenshots/ug-15-backup-restore.png)

*Figure: backup and restore tools (under **Settings** in the sidebar).*

Open **Backup and restore** from the same **left sidebar** as in the main window figure (section 4): it appears under the **Settings** group.

Use **Backup and restore** to create **backups** of your local database and **restore** from a backup file when replacing a computer or recovering from failure.

**Best practice:** schedule regular backups to an **encrypted** external disk or secure network location your profession allows. A backup is only useful if you can **find it** and **restore** it successfully—test restore on a non-production machine if your vendor recommends it.

Minimum recommendation: one backup per working day and one verified restore test per month.

---

## 15. GDPR (privacy & compliance)

![GDPR area — tabs for audit log, export, erasure, retention, and records](./user-guide/screenshots/ug-08-gdpr.png)

*Figure: privacy and compliance workspace with tabbed tools.*

The **GDPR** section supports privacy workflows such as:

- **Audit log** — record of access and changes (as implemented in your version).
- **Data export** for a data subject (portability), when you use the provided export actions.
- **Erasure** workflows where the product supports them, subject to your own legal retention duties.
- **Retention** settings or documentation you maintain in the app.
- Storage for **DPIA** and **ROPA** documentation where the UI provides fields or uploads.

**This software assists** with documentation and process; **legal compliance** remains your responsibility as the data controller. Consult your DPO or legal advisor for retention periods and medical secrecy rules applicable to you.

Use this section as operational support for your compliance workflow, and align it with your internal policies and legal advice.

---

## 16. Data location and confidentiality

- Primary data is kept in a **local database file** (often named along the lines of `facturation.db`) under the application’s **user data** folder on the computer.
- **PDFs** and exports are saved where you or the app choose on disk.
- Treat the workstation like any other system handling **personal health information**: OS updates, disk encryption, physical access control, and antivirus according to your policy.

If you work on multiple machines, define a clear rule for which device is authoritative and how backups are transferred securely.

---

## 17. Optional mobile app

Your vendor may provide a **separate mobile client** (not required for desktop use). Mobile scope and setup are described in technical documentation supplied with that package.

---

## 18. Troubleshooting (short)

| Issue | What to try |
| --- | --- |
| Cannot open **Invoice history** / **Monthly revenue** / **Quotes history** / **Email** | Confirm **Pro** license is active in **Settings**. |
| **Email** fails | Check internet, account password or app password, and provider security settings; confirm OAuth was configured for your build (vendor). |
| **PDF** looks wrong or fails | Ask support about the PDF engine (LaTeX vs fallback) on your machine. |
| App **locks** constantly | Increase idle timeout in **Settings** / **Security** or disable if policy allows. |
| **Lost data** | Restore from **Backup and restore** or a recent **JSON export** if you have one. |

If a problem persists after these checks, capture screenshots and exact error messages before contacting support; this reduces diagnosis time.

---

## 19. Glossary

| Term | Meaning |
| --- | --- |
| **Appointment / session** | A dated encounter with duration and price, used for scheduling and billing. |
| **Invoice** | A formal bill generated from one or more sessions. |
| **Quote** | An estimate or proposition, often before services are finalized. |
| **Practitioner profile** | Your professional identity block on documents. |
| **SIRET / ADELI** | French business and professional registration identifiers (examples; your country may use other fields). |
| **GDPR** | EU General Data Protection Regulation; features help you document and execute common rights and obligations. |
| **DPIA** | Data protection impact assessment. |
| **ROPA** | Record of processing activities. |
| **Doctolib** | A third-party agenda platform; import brings data from its **CSV** exports into this app when licensed. |
| **Pro** | Paid tier with additional modules (history, analytics, integrations) as licensed. |

---

## 20. Document control

| | |
| --- | --- |
| **Software name** | Liberal Practice Manager |
| **Suggested review** | After each major upgrade your vendor ships |

Replace bracketed placeholders (**[your vendor or support channel]**, etc.) before sending this PDF or link to clients.
