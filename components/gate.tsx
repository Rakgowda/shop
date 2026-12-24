/** Frame for the pages before signing in, beside a sample of what the shop log does. */
export function Gate({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="gate">
      <aside aria-hidden="true">
        <span className="tag">Shop log</span>
        <div className="sample">
          <p><b>Ragi</b><span>3 bags</span></p>
          <p className="weights">55 + 53 + 54.5</p>
          <p><b>162.5 kg</b><span>x ₹40</span></p>
          <p className="sum"><span>Money out</span><b>₹6,500</b></p>
        </div>
      </aside>
      <main>
        <h1>{title}</h1>
        {children}
      </main>
    </div>
  );
}
