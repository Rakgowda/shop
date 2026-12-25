/** Filters behind one tap. Opens by itself when something in it is in use. */
export function Filters({ open, children }: { open: boolean; children: React.ReactNode }) {
  return <details className="filter-box" open={open}><summary>Filter</summary>{children}</details>;
}

/** The first few rows of a list, with the rest behind one tap. */
export function ShortList({ children, show = 4 }: { children: React.ReactNode[]; show?: number }) {
  // Hiding a single row would save no space.
  const cut = children.length > show + 1 ? show : children.length;
  return (
    <>
      <ul className="low-list">{children.slice(0, cut)}</ul>
      {cut < children.length && (
        <details>
          <summary>{children.length - cut} more</summary>
          <ul className="low-list">{children.slice(cut)}</ul>
        </details>
      )}
    </>
  );
}

/** One part of a long page, closed until it's needed. */
export function Panel({ id, title, about, open, children }: {
  id?: string; title: string; about: string; open?: boolean; children: React.ReactNode;
}) {
  return (
    <details className="panel" id={id} open={open}>
      <summary><h2>{title}</h2><small>{about}</small></summary>
      <div>{children}</div>
    </details>
  );
}
