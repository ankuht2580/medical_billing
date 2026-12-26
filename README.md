# MedRegister UP

A React and JavaScript demo of a public register for retail and hospital-attached pharmacies in Uttar Pradesh. All credentials, locations, stock, and prices are sample data; this is not an official FSDA website.

```powershell
npm install
npm run dev
```

Choose a pharmacy to see its license, registered pharmacist, licensed premises, and QR link. Use **Copy link** to share the pharmacy page. Click a status card to filter the stock list, search by medicine name, and sort by name or stock level. Hospital listings can also be sorted by patient price. They show manufacturer, purchase price (PTR), and patient price (PTC) per listed pack. The demo's low stock threshold is 1 to 10 packs, and its next update is due seven days after the listed update date.

## Owner demo

Open **Owner lookup** and try `0000000001` (hospital), `0000000002` (retail), or `0000000003` (multiple stores). Demo numbers must be 10 digits starting with `0`. These are fictional lookup numbers, not passwords. There is no SMS or identity verification. Never put real owner phone numbers in public Blob JSON.

The workspace guides a weekly update in three steps:

1. **Update stock.** Use **Edit manually** to change details, add medicines, or remove medicines. Use **Import Excel** to replace the full list from an `.xlsx` workbook.
2. **Review changes.** **Preview draft** labels new and updated rows and lists removed medicines. Patients continue to see the published stock.
3. **Publish.** **Export JSON** downloads a replacement `<pharmacy-id>.json` dated today in India. An authorized uploader must review it, confirm the effective date, confirm that no newer snapshot has been published, and overwrite that store's blob in Azure Portal or Storage Explorer.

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
2. Create a dedicated Azure Blob container for **public demo data**. If policy permits anonymous blob access, enable it on the storage account, set the container access level to **Blob (anonymous read access for blobs only)**, and upload the generated files to the container root. Configure Blob service CORS to allow `GET` from your exact Static Web Apps origin (and the local Vite origin if testing locally). Give authorized uploaders a scoped **Storage Blob Data Contributor** assignment; do not put credentials or SAS URLs in this app.
3. In GitHub, add **Settings → Secrets and variables → Actions → Variables** `VITE_BLOB_CONTAINER_URL`, with a value such as `https://youraccount.blob.core.windows.net/pharmacy-demo`. Start a new deployment by pushing to `main` (or rerun a run for a commit containing Blob support). For local testing, set `$env:VITE_BLOB_CONTAINER_URL` to that same URL before `npm run dev` or `npm run build`.
4. Confirm that the directory displays **Azure Blob Source**. After overwriting one store file, reload its public page or QR link in a second browser. No site rebuild is needed for stock changes.

With no configured URL, the app explicitly shows **Bundled Sample Data**. A configured Blob source that fails to load shows an error and a retry action, not sample stock. If anonymous Blob access is blocked by policy, use an authenticated server-side integration instead of exposing storage credentials.

## Build

To create a deployable, self-contained `dist\index.html`:

```powershell
$env:VITE_PUBLIC_SITE_URL = 'https://pharmacies.example.org/'
npm run build
```

`VITE_PUBLIC_SITE_URL` is optional; it overrides the base URL used for QR links. Otherwise QR codes use the current site and add a `pharmacy` query parameter. Local preview links are not publicly reachable. A real owner publishing workflow needs authenticated, server-side authorization.

Run `npm test` for the registry, Blob, and Excel import checks.
