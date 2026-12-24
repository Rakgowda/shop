"use client";

import { requestReset, resetPassword, signIn, signUp } from "@/lib/actions/account";
import { CURRENCIES } from "@/lib/format";
import { Feedback } from "./feedback";
import { useSubmit } from "./use-submit";

export function SignInForm() {
  const { result, pending, onSubmit } = useSubmit(signIn);
  return (
    <form method="post" onSubmit={onSubmit} className="stack">
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>Sign in</button>
    </form>
  );
}

export function SignUpForm() {
  const { result, pending, onSubmit } = useSubmit((form) => {
    form.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
    return signUp(form);
  });
  return (
    <form method="post" onSubmit={onSubmit} className="stack">
      <label>
        Shop name
        <input name="shop_name" autoComplete="organization" maxLength={80} required />
      </label>
      <label>
        Currency
        <select name="currency" defaultValue="" required>
          <option value="" disabled>Choose a currency</option>
          {Object.entries(CURRENCIES).map(([code, name]) => (
            <option key={code} value={code}>{name} ({code})</option>
          ))}
        </select>
      </label>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="new-password" minLength={8} required />
        <small>At least 8 characters</small>
      </label>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>Create account</button>
    </form>
  );
}

export function ForgotForm() {
  const { result, pending, onSubmit } = useSubmit(requestReset);
  return (
    <form method="post" onSubmit={onSubmit} className="stack">
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>Send reset link</button>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { result, pending, onSubmit } = useSubmit(resetPassword);
  return (
    <form method="post" onSubmit={onSubmit} className="stack">
      <input type="hidden" name="token" value={token} />
      <label>
        New password
        <input name="password" type="password" autoComplete="new-password" minLength={8} required />
        <small>At least 8 characters</small>
      </label>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>Save new password</button>
    </form>
  );
}
