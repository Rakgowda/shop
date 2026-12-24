"use client";

import { addExpense, addPayment, updateParty } from "@/lib/actions/money";
import { addStaff, updateShop } from "@/lib/actions/settings";
import { importProducts } from "@/lib/actions/products";
import { moneyInput } from "@/lib/format";
import type { Party, User } from "@/lib/types";
import { Feedback } from "./feedback";
import { useSubmit } from "./use-submit";

const clear = (form: HTMLFormElement) => form.reset();

export function PaymentForm({ party, today }: { party: Party; today: string }) {
  const { result, pending, onSubmit } = useSubmit(addPayment);
  return (
    <form onSubmit={onSubmit} className="stack">
      <input type="hidden" name="party" value={party.id} />
      <div className="fields">
        <label>
          Amount
          {/* Remounts after each payment so it always starts at what is still owed. */}
          <input key={party.balance} name="amount" inputMode="decimal" required
            defaultValue={moneyInput(party.balance)} />
        </label>
        <label>Date<input name="date" type="date" max={today} defaultValue={today} required /></label>
        <label className="wide">Note (optional)<input name="note" maxLength={500} /></label>
      </div>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>Record payment</button>
    </form>
  );
}

export function PartyForm({ party }: { party: Party }) {
  const { result, pending, onSubmit } = useSubmit(updateParty);
  return (
    <form onSubmit={onSubmit} className="stack">
      <input type="hidden" name="id" value={party.id} />
      <label>Name<input name="name" maxLength={120} defaultValue={party.name} required /></label>
      <label>
        Phone (optional)
        <input name="phone" type="tel" maxLength={30} defaultValue={party.phone} />
        <small>Start with + and the country code to share bills straight to their WhatsApp</small>
      </label>
      <Feedback result={result} />
      <button disabled={pending}>Save changes</button>
    </form>
  );
}

export function ExpenseForm({ today, categories }: { today: string; categories: string[] }) {
  const { result, pending, onSubmit } = useSubmit(addExpense, clear);
  return (
    <form onSubmit={onSubmit} className="stack">
      <div className="fields">
        <label className="wide">
          Spent on
          <input name="category" maxLength={60} list="categories" autoComplete="off" required />
          <small>Rent, electricity, wages, transport</small>
          <datalist id="categories">
            {categories.map((category) => <option key={category} value={category} />)}
          </datalist>
        </label>
        <label>Amount<input name="amount" inputMode="decimal" autoComplete="off" required /></label>
        <label>Date<input name="date" type="date" max={today} defaultValue={today} required /></label>
        <label className="wide">Note (optional)<input name="note" maxLength={500} /></label>
      </div>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>Add expense</button>
    </form>
  );
}

export function ShopForm({ user }: { user: User }) {
  const { result, pending, onSubmit } = useSubmit(updateShop);
  return (
    <form onSubmit={onSubmit} className="stack">
      <label>Shop name<input name="shop_name" maxLength={80} defaultValue={user.shop_name} required /></label>
      <label>Address<textarea name="address" rows={2} maxLength={300} defaultValue={user.address} /></label>
      <label>Phone<input name="phone" type="tel" maxLength={30} defaultValue={user.phone} /></label>
      <label>Tax number, such as GSTIN<input name="tax_number" maxLength={40} defaultValue={user.tax_number} /></label>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>Save changes</button>
    </form>
  );
}

export function StaffForm() {
  const { result, pending, onSubmit } = useSubmit(addStaff, clear);
  return (
    <form onSubmit={onSubmit} className="stack">
      <div className="fields">
        <label>Name<input name="name" maxLength={80} autoComplete="off" required /></label>
        <label>Email<input name="email" type="email" autoComplete="off" required /></label>
        <label className="wide">
          Password
          <input name="password" type="password" minLength={8} autoComplete="new-password" required />
          <small>At least 8 characters. Share it with them yourself.</small>
        </label>
      </div>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>Add staff member</button>
    </form>
  );
}

export function ImportForm() {
  const { result, pending, onSubmit } = useSubmit(importProducts, clear);
  return (
    <form onSubmit={onSubmit} className="stack">
      <label>CSV file<input name="file" type="file" accept=".csv,text/csv" required /></label>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>Import products</button>
    </form>
  );
}
