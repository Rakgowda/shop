import type { Result } from "@/lib/actions";

export function Feedback({ result }: { result: Result }) {
  return (
    <div aria-live="polite">
      {result.error && <p className="feedback error">{result.error}</p>}
      {result.message && <p className="feedback done">{result.message}</p>}
    </div>
  );
}
