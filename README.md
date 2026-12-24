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

Everything is stored in a SQLite file, `data/shop.db`, created on first use. Back up that folder.

Platforms such as Vercel don't keep files on disk. To host there, set `DATABASE_URL` and `DATABASE_AUTH_TOKEN` to a hosted libSQL database such as Turso (see `.env.example`).

## Password reset emails

"Forgot your password?" emails a link that works once and lasts 1 hour. While developing, the link is printed in the terminal instead. For production, set these (in `.env.local` or your host's settings):

- `APP_URL`: the site's public address, such as `https://shop.example.com`
- `SMTP_URL`: your mail provider's address, such as `smtps://user:password@smtp.example.com:465`
- `MAIL_FROM`: the sender, such as `Shop log <no-reply@example.com>`

If the username or password has special characters, URL-encode them (`@` becomes `%40`).

## How the numbers work

- Stock is everything bought minus everything sold. You can't sell more than you have.
- Profit on sales is sales income minus the average buying cost of the items sold.
- Money is stored in whole cents or paise, and quantities to 3 decimals.

## Layout

- `app/`: pages
- `components/`: forms and lists
- `lib/`: database, sign-in, queries and server actions

`npm test` runs the unit tests and `npm run typecheck` checks types.
