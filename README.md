# MedRegister UP

A React and JavaScript demo of a public register for retail and hospital-attached pharmacies in Uttar Pradesh. All credentials, locations, stock, and prices are sample data; this is not an official FSDA website.

```powershell
npm install
npm run dev
```

Choose a pharmacy to see its license, registered pharmacist, licensed premises, and QR link. Use **Copy link** to share the pharmacy page. Click a status card to filter the stock list, search by medicine name, and sort by name or stock level. Hospital listings can also be sorted by patient price. They show manufacturer, purchase price (PTR), and patient price (PTC) per listed pack. The demo's low stock threshold is 1 to 10 packs, and its next update is due seven days after the listed update date.

## Owner demo

Open **Owner lookup** and try `0000000001` (hospital), `0000000002` (retail), or `0000000003` (multiple stores). Demo numbers must be 10 digits starting with `0`. These are fictional lookup numbers, not passwords; they open the workspace but cannot publish. Never put real owner phone numbers in public Blob JSON.

On the deployed site, authorized staff can instead **Sign in with GitHub** and choose **Open my stores** to see the stores they can publish for.

The workspace guides a weekly update in three steps:

1. **Update stock.** Use **Edit manually** to change details, add medicines, or remove medicines. Use **Import Excel** to replace the full list from an `.xlsx` workbook.
2. **Review changes.** **Preview draft** labels new and updated rows and lists removed medicines. Patients continue to see the published stock.
3. **Publish.** Signed-in, authorized staff select **Publish to Azure** and confirm. The public page updates immediately and is dated today in India. Without publishing access, **Export JSON** downloads a replacement `<pharmacy-id>.json` for an authorized uploader to place in Blob Storage.

Drafts are saved only in the browser used to create them. Public views never read local drafts. **Discard draft** returns to the published list. Owners can also **Print QR poster** for display at the pharmacy.

### Excel import

In **Import Excel**, select **Download current stock (.xlsx)**, edit the workbook, then drag it into the dialog or browse to it. The first sheet is imported; the file must be an `.xlsx` workbook no larger than 5 MB, with no more than 2,000 medicines. The import replaces the draft's whole list, so rows deleted from the workbook are removed from the draft.

| Column | Retail | Hospital | Rules |
|---|---|---|---|
| Medicine ID | Optional | Optional | Keep existing IDs. Leave blank for new medicines and one is generated. |
| Brand, Generic name, Strength, Pack | Required | Required | Text, up to 120 characters. |
| Quantity (packs) | Required | Required | Whole number, 0 or more. |
| Manufacturer | Ignored | Required | Text, up to 120 characters. |
| PTR (INR), PTC (INR) | Ignored | Required | Rupee amount with up to 2 decimals. |

The importer recognizes common header variants such as `Qty`, `Pack size`, and `Patient price`. The header row must be within the first 10 rows. If any row has a problem, nothing is imported; the dialog lists the spreadsheet row, column, and issue. A valid file shows how many medicines will be added, updated, and removed before **Apply to draft**. Format strength columns as Text in Excel so values such as `5/10` are not converted to dates.

## Connect Azure Blob Storage

1. Run `npm run export:demo` to generate `blob-demo\directory.json` and one `<pharmacy-id>.json` per store. The directory contains display names, IDs, and fictional lookup mappings. The store files contain only the public profile and weekly stock.
2. Create a dedicated Azure Blob container for **public demo data**. If policy permits anonymous blob access, enable it on the storage account, set the container access level to **Blob (anonymous read access for blobs only)**, and upload the generated files to the container root. Configure Blob service CORS to allow `GET` from your exact Static Web Apps origin (and the local Vite origin if testing locally). Give authorized uploaders a scoped **Storage Blob Data Contributor** assignment. Never put credentials or SAS URLs in the front end or in `VITE_` variables.
3. Set `VITE_BLOB_CONTAINER_URL` in `.env.production` to the public container URL, such as `https://youraccount.blob.core.windows.net/pharmacy-demo`, and push to `main`. Production builds read this file. `npm run dev` does not, so local development uses bundled sample data unless you set `$env:VITE_BLOB_CONTAINER_URL`.
4. Confirm that the directory displays **Azure Blob Source**. After overwriting one store file, reload its public page or QR link in a second browser. No site rebuild is needed for stock changes.

With no configured URL, the app explicitly shows **Bundled Sample Data**. A configured Blob source that fails to load shows an error and a retry action, not sample stock. If anonymous Blob access is blocked by policy, use an authenticated server-side integration instead of exposing storage credentials.

## Direct publishing

The `api` folder is an Azure Functions app (Node.js 22) deployed with the Static Web App. Its Static Web Apps route requires a signed-in user. `staticwebapp.config.json` disables the Microsoft Entra sign-in route, so GitHub is the only provider the app offers.

- `GET /api/publisher` returns the signed-in user and the pharmacy IDs they may publish for.
- `PUT /api/pharmacies/{id}` checks that allowlist, then revalidates the stock with the same rules as the browser. It keeps the pharmacy profile from the published file, so only the medicine list changes, and sets the date to today in India. Before replacing `<id>.json`, it saves the current file as `history/<id>/<date>_<timestamp>.json` in the same publicly readable container, so a backup is readable by anyone who has its exact URL. It rejects the update with a conflict if the published file changed after the owner loaded it.

Configure the Static Web App's environment variables:

| Setting | Value |
|---|---|
| `PHARMACY_PUBLISHERS` | JSON allowlist such as `{"github:octocat":["gomti-care"]}`. Keys are `provider:username`, case-insensitive. |
| `PHARMACY_CONTAINER_SAS_URL` | Container URL with a service SAS granting read, create, and write (`rcw`) only. Generate it from a stored access policy so it can be revoked. |

To revoke publishing access, delete or shorten the container's stored access policy, or remove the user from `PHARMACY_PUBLISHERS`. Before the policy expires, create a new SAS and update the setting. Shared key access must remain enabled for the SAS to work. Keep `PHARMACY_CONTAINER_SAS_URL` out of source control.

## Build

To create a deployable, self-contained `dist\index.html`:

```powershell
$env:VITE_PUBLIC_SITE_URL = 'https://pharmacies.example.org/'
npm run build
```

`VITE_PUBLIC_SITE_URL` is optional; it overrides the base URL used for QR links. Otherwise QR codes use the current site and add a `pharmacy` query parameter. Local preview links are not publicly reachable.

Run `npm test` for the registry, Blob, Excel import, and publishing API checks. Run `npm install` in `api` before running the Functions app locally.
