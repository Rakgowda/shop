import { SearchForm } from "@/components/search-form";
import { DeleteButton } from "@/components/delete-button";
import { ExpenseForm } from "@/components/owner-forms";
import { deleteExpense } from "@/lib/actions/money";
import { requireManager } from "@/lib/auth";
import { addDays, displayDate, isDate, money, monthStart, today } from "@/lib/format";
import { listExpenses } from "@/lib/queries";

export const metadata = { title: "Expenses" };

type Props = { searchParams: Promise<{ month?: string | string[] }> };

export default async function Expenses({ searchParams }: Props) {
  const user = await requireManager();
  const { month } = await searchParams;
  const date = today(user.timezone);
  const from = typeof month === "string" && isDate(`${month}-01`) ? `${month}-01` : monthStart(date);
  const expenses = await listExpenses(user.shop_id, from, addDays(monthStart(from, 1), -1));
  const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  return (
    <div className="split">
      <section>
        <h1>Expenses</h1>
        <ExpenseForm today={date} currency={user.currency} categories={[...new Set(expenses.map((expense) => expense.category))]} />
      </section>
      <section>
        <SearchForm key={from} action="/expenses" className="filters">
          <label>Month<input type="month" name="month" defaultValue={from.slice(0, 7)} required /></label>
          <button>Show</button>
        </SearchForm>
        <p className="big">{money(total, user.currency)}</p>
        {expenses.length ? (
          <ul className="low-list lined">
            {expenses.map((expense) => (
              <li key={expense.id}>
                <span>
                  {expense.category}{" "}
                  <small>{displayDate(expense.date)}{expense.note && `, ${expense.note}`}</small>
                </span>
                <span>
                  <strong>{money(expense.amount, user.currency)}</strong>{" "}
                  {user.role === "owner" && (
                    <DeleteButton id={expense.id} action={deleteExpense} label={`Delete expense: ${expense.category}`}
                      confirmText={`Delete this ${money(expense.amount, user.currency)} expense?`}>
                      Delete
                    </DeleteButton>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : <p>No expenses this month.</p>}
      </section>
    </div>
  );
}
