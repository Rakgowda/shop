import { DeleteButton } from "@/components/delete-button";
import { Panel } from "@/components/more";
import { ImportForm, RestoreForm, ShopForm, StaffForm } from "@/components/owner-forms";
import { removeStaff, setManager } from "@/lib/actions/settings";
import { requireOwner } from "@/lib/auth";
import { all } from "@/lib/db";

export const metadata = { title: "Settings" };

const EXPORTS = [
  ["products", "Products"],
  ["log", "Log"],
  ["credit", "Credit"],
  ["payments", "Payments"],
  ["expenses", "Expenses"],
];

type Props = { searchParams: Promise<{ open?: string | string[] }> };

export default async function Settings({ searchParams }: Props) {
  const user = await requireOwner();
  const { open } = await searchParams;
  const staff = await all<{ id: number; name: string; email: string; manager: number }>(
    "SELECT id, name, email, manager FROM users WHERE owner_id = ? ORDER BY name",
    [user.shop_id],
  );
  return (
    <>
      <h1>Settings</h1>
      <div className="narrow">
        <Panel title="Shop details" about="What appears on your bills">
          <ShopForm user={user} />
        </Panel>
        <Panel title="Staff" about={staff.length ? staff.map((person) => person.name).join(", ") : "Give others their own sign-in"}>
          <p><b>Staff</b> log sales and returns and look up products. They can&apos;t see buy prices.</p>
          <p>
            <b>Managers</b> also log purchases and damaged stock, add and edit products, and handle credit, expenses
            and cash closing.
          </p>
          <p>Only you can see profit and reports, change or delete past entries, and open these settings.</p>
          {staff.length > 0 && (
            <ul className="low-list">
              {staff.map((person) => (
                <li key={person.id}>
                  <span>{person.name} <small>{person.email}, {person.manager ? "manager" : "staff"}</small></span>
                  <span className="item-tools">
                    <DeleteButton id={person.id} action={setManager.bind(null, !person.manager)} className="quiet"
                      label={`Make ${person.name} ${person.manager ? "staff" : "a manager"}`}
                      confirmText={person.manager
                        ? `Make ${person.name} staff? They'll only be able to log sales and returns.`
                        : `Make ${person.name} a manager? They'll see buy prices, credit, expenses and cash.`}>
                      {person.manager ? "Make staff" : "Make manager"}
                    </DeleteButton>
                    <DeleteButton id={person.id} action={removeStaff} label={`Remove ${person.name}`}
                      confirmText={`Remove ${person.name}? They'll be signed out and can't sign in again. Sales they logged stay.`}>
                      Remove
                    </DeleteButton>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <details><summary>Add a staff member</summary><StaffForm /></details>
        </Panel>
        <Panel title="Export" about="Open your records in Excel or Google Sheets">
          <p>Download your records as CSV files, which open in Excel and Google Sheets.</p>
          <p className="actions">
            {EXPORTS.map(([file, name]) => <a key={file} href={`/export/${file}`} className="button" download>{name}</a>)}
          </p>
        </Panel>
        <Panel title="Backup" about="Save or restore everything in one file">
          <p>
            One file with everything: products, bills, credit, expenses and cash closings. Keep a copy
            somewhere other than this computer. Staff sign-ins aren&apos;t included.
          </p>
          <p className="actions">
            <a href="/backup" className="button" download>Download backup</a>
            <a href="/backup?photos=0" className="button" download>Without photos</a>
          </p>
          <details>
            <summary>Restore a backup</summary>
            <p>This replaces everything in this shop. Download a backup first if you might want today&apos;s records.</p>
            <RestoreForm />
          </details>
        </Panel>
        <Panel id="import" open={open === "import"} title="Import products" about="Add many products from a file">
          <p>
            Use a CSV file with these columns: Name, Buy price, Sell price, and any of Product code, Barcode,
            HSN code, Category, Unit, Tax %, Low stock level, Empty bag weight, Stock and Notes. The products export has the same layout.
          </p>
          <p>A product with the same name is updated. Its stock isn&apos;t changed.</p>
          <ImportForm />
        </Panel>
      </div>
    </>
  );
}
