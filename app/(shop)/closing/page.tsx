import { SearchForm } from "@/components/search-form";
import Link from "@/components/link";
import { DeleteButton } from "@/components/delete-button";
import { ClosingForm, Difference } from "@/components/owner-forms";
import { deleteClosing } from "@/lib/actions/money";
import { requireManager } from "@/lib/auth";
import { closingFor, listClosings } from "@/lib/closing";
import { displayDate, isDate, money, today } from "@/lib/format";
import { METHODS, methodName } from "@/lib/types";

export const metadata = { title: "Cash" };

const SOURCES = ["Sales", "Credit collected", "Refunds", "Purchases", "Paid to suppliers", "Expenses"];
type Props = { searchParams: Promise<{ date?: string | string[] }> };

export default async function ClosingPage({ searchParams }: Props) {
  const user = await requireManager();
  const query = await searchParams;
  const now = today(user.timezone);
  const date = typeof query.date === "string" && isDate(query.date) && query.date <= now ? query.date : now;
  const [{ current, previous, from, moves }, closings] = await Promise.all([
    closingFor(user.shop_id, date),
    listClosings(user.shop_id),
  ]);
  const cash = (value: number) => money(value, user.currency);
  const amount = (method: string, source?: string) =>
    moves
      .filter((move) => move.method === method && (!source || move.source === source))
      .reduce((sum, move) => sum + move.amount, 0);
  // Entries with no method recorded get a column only when there are some.
  const methods = [...METHODS, ...(moves.some((move) => !move.method) ? [""] : [])];
  const start = previous ? previous.counted - previous.taken : 0;

  return (
    <>
      <h1>Cash closing</h1>
      <SearchForm key={date} action="/closing" className="filters">
        <label>Day<input type="date" name="date" max={now} defaultValue={date} required /></label>
        <button>Show</button>
      </SearchForm>
      <div className="split">
        <section>
          <h2>{current ? `Closed ${displayDate(date)}` : `Close ${displayDate(date)}`}</h2>
          <ClosingForm key={date} date={date} expected={start + amount("cash")} first={!previous}
            current={current} currency={user.currency} />
        </section>
        <div>
          <section>
            <h2>Money in and out</h2>
            <p>{from < date ? `Everything from ${displayDate(from)} to ${displayDate(date)}, since your last closing.` : `Everything on ${displayDate(date)}.`}</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th></th>{methods.map((method) => <th key={method}>{methodName(method, user.currency)}</th>)}</tr></thead>
                <tbody>
                  {previous && <tr><th>Left from last closing</th><td>{cash(start)}</td>{methods.slice(1).map((method) => <td key={method} />)}</tr>}
                  {SOURCES.filter((source) => moves.some((move) => move.source === source)).map((source) => (
                    <tr key={source}>
                      <th>{source}</th>
                      {methods.map((method) => <td key={method}>{cash(amount(method, source))}</td>)}
                    </tr>
                  ))}
                  <tr className="sum">
                    <th>Total</th>
                    {methods.map((method) => <td key={method}>{cash(amount(method) + (method === "cash" ? start : 0))}</td>)}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <section>
            <h2>Past closings</h2>
            {closings.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Day</th><th>Expected</th><th>Counted</th><th>Taken out</th><th>Difference</th><th></th></tr></thead>
                  <tbody>
                    {closings.map((closing) => (
                      <tr key={closing.id}>
                        <th><Link href={`/closing?date=${closing.date}`}>{displayDate(closing.date)}</Link>{closing.note && <small> {closing.note}</small>}</th>
                        <td>{cash(closing.expected)}</td><td>{cash(closing.counted)}</td><td>{cash(closing.taken)}</td>
                        <td><Difference amount={closing.counted - closing.expected} currency={user.currency} /></td>
                        <td>
                          {user.role === "owner" && (
                            <DeleteButton id={closing.id} action={deleteClosing} label={`Delete closing for ${displayDate(closing.date)}`}
                              confirmText={`Delete the closing for ${displayDate(closing.date)}? Your entries stay, and the next closing will cover this day too.`}>
                              Delete
                            </DeleteButton>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p>Count the drawer at the end of the day and save it here.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
