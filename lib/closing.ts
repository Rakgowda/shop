import "server-only";
import { all } from "./db";
import { addDays } from "./format";

export type Closing = {
  id: number;
  date: string;
  opening: number;
  counted: number;
  taken: number;
  note: string;
};

// Every way money comes in (positive) or goes out (negative).
const MOVES = `
  SELECT date, method,
    CASE kind WHEN 'sell' THEN 'Sales' WHEN 'buy' THEN 'Purchases' ELSE 'Refunds' END AS source,
    CASE kind WHEN 'sell' THEN paid ELSE -paid END AS amount
  FROM bills WHERE shop_id = :shop AND paid > 0
  UNION ALL
  SELECT y.date, y.method,
    CASE p.kind WHEN 'customer' THEN 'Credit collected' ELSE 'Paid to suppliers' END,
    CASE p.kind WHEN 'customer' THEN y.amount ELSE -y.amount END
  FROM payments y JOIN parties p ON p.id = y.party_id WHERE p.shop_id = :shop
  UNION ALL
  SELECT date, method, 'Expenses', -amount FROM expenses WHERE shop_id = :shop`;

export type Move = { source: string; method: string; amount: number };

/** What a closing on `date` covers: everything since the closing before it. */
export async function closingFor(shop: number, date: string) {
  const rows = await all<Closing>(
    "SELECT * FROM closings WHERE shop_id = ? AND date <= ? ORDER BY date DESC LIMIT 2",
    [shop, date],
  );
  const current = rows.find((row) => row.date === date);
  const previous = rows.find((row) => row.date < date);
  const from = previous ? addDays(previous.date, 1) : date;
  const moves = await all<Move>(
    `SELECT source, method, SUM(amount) AS amount FROM (${MOVES})
     WHERE date BETWEEN :from AND :date GROUP BY source, method`,
    { shop, from, date },
  );
  return { current, previous, from, moves };
}

/** Latest first, each with what should have been in the drawer. */
export async function listClosings(shop: number): Promise<(Closing & { expected: number })[]> {
  const [closings, days] = await Promise.all([
    all<Closing>("SELECT * FROM closings WHERE shop_id = ? ORDER BY date", [shop]),
    all<{ date: string; amount: number }>(
      `SELECT date, SUM(amount) AS amount FROM (${MOVES}) WHERE method = 'cash' GROUP BY date ORDER BY date`,
      { shop },
    ),
  ]);
  let next = 0;
  return closings
    .map((closing, index) => {
      const previous = closings[index - 1];
      let expected = previous ? previous.counted - previous.taken : closing.opening;
      for (; next < days.length && days[next].date <= closing.date; next++)
        // Before the first closing, only that day itself counts.
        if (previous || days[next].date === closing.date) expected += days[next].amount;
      return { ...closing, expected };
    })
    .reverse();
}
