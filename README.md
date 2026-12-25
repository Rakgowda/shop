# Shop log

A Next.js site where shop owners log what they buy and sell. Each account has its own products, and stock and profit are worked out from the log.

## Run it

Needs Node.js 22.18 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and create an account. For production, use `npm run build` and then `npm start`.

## Where data lives

Everything is stored in a SQLite file, `data/shop.db`, created on first use. Back up that folder, or use Settings to download a backup of one shop.

Platforms such as Vercel don't keep files on disk. To host there, set `DATABASE_URL` and `DATABASE_AUTH_TOKEN` to a hosted libSQL database such as Turso (see `.env.example`).

## Password reset emails

"Forgot your password?" emails a link that works once and lasts 1 hour. While developing, the link is printed in the terminal instead. For production, set these (in `.env.local` or your host's settings):

- `APP_URL`: the site's public address, such as `https://shop.example.com`
- `SMTP_URL`: your mail provider's address, such as `smtps://user:password@smtp.example.com:465`
- `MAIL_FROM`: the sender, such as `Shop log <no-reply@example.com>`

If the username or password has special characters, URL-encode them (`@` becomes `%40`).

## What it does

- Log sales, purchases, returns and damaged stock, with several items on one bill
- Print bills or share them on WhatsApp
- Track what customers owe you and what you owe suppliers
- GST bills with CGST and SGST or IGST, HSN codes and GSTINs, and a monthly GST summary
- Discounts on an item or a whole bill, as an amount or a percentage
- Totals bought and sold of each item, for any dates
- Weighing bag by bag, with the empty bag's weight (saved on each product) taken off and every weight kept on the bill
- UPI codes that fill in the exact amount (add your UPI ID in Settings)
- Daily cash closing, to compare the drawer with the log
- Backup and restore in one file
- Reports by day, week, month and product, expenses, expiry dates, low stock warnings, product photos
- Find products with a barcode scanner or the phone camera (the camera needs https, or localhost)
- Import products from CSV, and export everything to CSV
- Staff accounts that can log sales and returns but not see buy prices or profit
- Managers, who also log purchases, edit products and handle credit, expenses and cash closing, but don't see profit or change past entries

## How the numbers work

- Stock is purchases plus returns, minus sales and damaged stock. It can't go below zero.
- Each product has a tax rate. When logging, choose whether the prices you typed include tax or need it added on top. Totals always include tax, and the bill shows how much of it is tax.
- Discounts come off before tax. One on the whole bill is shared across its items by price.
- A cash closing covers everything paid in cash since the closing before it. It isn't frozen: editing an old entry changes what was expected.
- Profit is sales without tax, minus the average cost (without tax) of what was sold, damaged stock and expenses. If you can't claim back tax on purchases, leave product tax rates empty.
- Expiry warnings assume you sell the stock that expires soonest first, and never sell expired stock.
- Money is stored in whole cents or paise, and quantities to 3 decimals.

## Layout

- `app/`: pages
- `components/`: forms and lists
- `lib/`: database, sign-in, queries and server actions (`lib/actions/`)
- `lib/migrations.ts`: database changes, applied automatically when the site starts being used

`npm test` runs the unit tests and `npm run typecheck` checks types.
