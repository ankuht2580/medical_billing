# MedRegister UP

A React and JavaScript demo of a public register for retail and hospital-attached pharmacies in Uttar Pradesh. All credentials, locations, stock, and prices are sample data; this is not an official FSDA website.

```powershell
npm install
npm run dev
```

Choose a pharmacy to see its license, registered pharmacist, licensed premises, and QR link. Search or filter the weekly stock list by availability. Hospital listings also show manufacturer, purchase price (PTR), and patient price (PTC) per listed pack. The demo's low stock threshold is 1 to 10 packs, and its next update is due seven days after the listed update date.

**Update demo stock** saves quantities and the current India date in the current browser only. It does not publish changes to other visitors. To change the bundled sample data, edit `src\data.js` and rebuild.

To create a deployable, self-contained `dist\index.html`:

```powershell
$env:VITE_PUBLIC_SITE_URL = 'https://pharmacies.example.org/'
npm run build
```

Set that variable to the actual public HTTPS page URL and deploy `dist\index.html` there. QR codes add a `pharmacy` query parameter that opens the selected profile. With no configured URL, they use the address currently in the browser; local preview links are not publicly reachable. A real deployment needs verified records and an authenticated publishing workflow backed by shared storage.
