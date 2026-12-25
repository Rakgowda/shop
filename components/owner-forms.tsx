"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addExpense, addPayment, saveClosing, updateParty } from "@/lib/actions/money";
import { addStaff, updateShop } from "@/lib/actions/settings";
import { importProducts } from "@/lib/actions/products";
import type { Closing } from "@/lib/closing";
import { money, moneyInput, parseMoney } from "@/lib/format";
import { isGst } from "@/lib/india";
import { METHODS, methodName, type Party, type Result, type User } from "@/lib/types";
import { Feedback } from "./feedback";
import { clearToast, showToast } from "./toast";
import { useSubmit } from "./use-submit";

const clear = (form: HTMLFormElement) => form.reset();

function MethodField({ currency }: { currency: string }) {
  return (
    <label className="wide">
      Paid by
      <select name="method" defaultValue="cash">
        {METHODS.map((method) => <option key={method} value={method}>{methodName(method, currency)}</option>)}
      </select>
    </label>
  );
}

export function PaymentForm({ party, today, currency }: { party: Party; today: string; currency: string }) {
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
        <MethodField currency={currency} />
        <label className="wide">Note (optional)<input name="note" maxLength={500} /></label>
      </div>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>Record payment</button>
    </form>
  );
}

export function PartyForm({ party, currency }: { party: Party; currency: string }) {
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
      <label>
        {isGst(currency) ? "GSTIN" : "Tax number"} (optional)
        <input name="tax_number" maxLength={40} defaultValue={party.tax_number} />
      </label>
      <Feedback result={result} />
      <button disabled={pending}>Save changes</button>
    </form>
  );
}

export function ExpenseForm({ today, categories, currency }: { today: string; categories: string[]; currency: string }) {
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
        <MethodField currency={currency} />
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
      <label>
        {isGst(user.currency) ? "GSTIN" : "Tax number"}
        <input name="tax_number" maxLength={40} defaultValue={user.tax_number} />
        {isGst(user.currency) && <small>Leave empty if you aren&apos;t registered for GST</small>}
      </label>
      {isGst(user.currency) && (
        <label>
          UPI ID
          <input name="upi_id" maxLength={320} autoCapitalize="none" autoComplete="off" defaultValue={user.upi_id} />
          <small>Customers can then scan a code to pay the exact amount</small>
        </label>
      )}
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
        <label className="wide">
          Role
          <select name="role" defaultValue="staff">
            <option value="staff">Staff</option>
            <option value="manager">Manager</option>
          </select>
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

type ClosingProps = {
  date: string;
  /** Cash that should be there, before adding the opening amount typed for a first closing. */
  expected: number;
  first: boolean;
  current?: Closing;
  currency: string;
};

export function ClosingForm({ date, expected, first, current, currency }: ClosingProps) {
  const { result, pending, onSubmit } = useSubmit(saveClosing);
  const [opening, setOpening] = useState(current ? moneyInput(current.opening) : "0.00");
  const [counted, setCounted] = useState(current ? moneyInput(current.counted) : "");
  const shouldBe = expected + (first ? (parseMoney(opening) ?? 0) : 0);
  const count = parseMoney(counted);
  return (
    <form onSubmit={onSubmit} className="stack">
      <input type="hidden" name="date" value={date} />
      {first && (
        <label>
          Cash you started with
          <input name="opening" inputMode="decimal" required value={opening}
            onChange={(event) => setOpening(event.target.value)} />
          <small>Only needed this once. After this it carries over.</small>
        </label>
      )}
      <p>There should be <strong>{money(shouldBe, currency)}</strong> in the drawer.</p>
      <label>
        Cash you counted
        <input name="counted" inputMode="decimal" autoComplete="off" required value={counted}
          onChange={(event) => setCounted(event.target.value)} />
      </label>
      {count !== null && <p aria-live="polite"><Difference amount={count - shouldBe} currency={currency} /></p>}
      <label>
        Cash you&apos;re taking out (optional)
        <input name="taken" inputMode="decimal" autoComplete="off"
          defaultValue={current?.taken ? moneyInput(current.taken) : ""} />
        <small>To the bank or home. The rest stays for next time.</small>
      </label>
      <label>Note (optional)<input name="note" maxLength={500} defaultValue={current?.note} /></label>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>{current ? "Save changes" : "Close the day"}</button>
    </form>
  );
}

export function Difference({ amount, currency }: { amount: number; currency: string }) {
  if (!amount) return <span className="stock">Matches</span>;
  return (
    <span className="stock low">
      {money(Math.abs(amount), currency)} {amount < 0 ? "short" : "over"}
    </span>
  );
}

export function RestoreForm() {
  const router = useRouter();
  const [result, setResult] = useState<Result>({});
  const [pending, setPending] = useState(false);
  return (
    <form className="stack" onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const file = new FormData(form).get("backup");
      if (!confirm("Replace everything in this shop with the backup? Anything logged since the backup was made will be lost.")) return;
      clearToast();
      setPending(true);
      try {
        const response = await fetch("/backup", { method: "POST", body: file });
        setResult(showToast(
          response.headers.get("content-type")?.includes("json")
            ? await response.json()
            : { error: "The backup couldn't be uploaded. Your host may limit file sizes: try one without photos." },
        ));
        if (response.ok) {
          form.reset();
          router.refresh();
        }
      } catch {
        setResult(showToast({ error: "The upload was interrupted. Check your connection, then check your records before trying again." }));
      }
      setPending(false);
    }}>
      <label>Backup file<input name="backup" type="file" accept=".gz" required /></label>
      <Feedback result={result} />
      <button disabled={pending}>{pending ? "Restoring" : "Restore from backup"}</button>
    </form>
  );
}
