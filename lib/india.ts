/** GST state codes: the first two digits of a GSTIN. */
export const STATES: [code: string, name: string][] = [
  ["35", "Andaman and Nicobar Islands"],
  ["37", "Andhra Pradesh"],
  ["12", "Arunachal Pradesh"],
  ["18", "Assam"],
  ["10", "Bihar"],
  ["04", "Chandigarh"],
  ["22", "Chhattisgarh"],
  ["26", "Dadra and Nagar Haveli and Daman and Diu"],
  ["07", "Delhi"],
  ["30", "Goa"],
  ["24", "Gujarat"],
  ["06", "Haryana"],
  ["02", "Himachal Pradesh"],
  ["01", "Jammu and Kashmir"],
  ["20", "Jharkhand"],
  ["29", "Karnataka"],
  ["32", "Kerala"],
  ["38", "Ladakh"],
  ["31", "Lakshadweep"],
  ["23", "Madhya Pradesh"],
  ["27", "Maharashtra"],
  ["14", "Manipur"],
  ["17", "Meghalaya"],
  ["15", "Mizoram"],
  ["13", "Nagaland"],
  ["21", "Odisha"],
  ["97", "Other Territory"],
  ["34", "Puducherry"],
  ["03", "Punjab"],
  ["08", "Rajasthan"],
  ["11", "Sikkim"],
  ["33", "Tamil Nadu"],
  ["36", "Telangana"],
  ["16", "Tripura"],
  ["09", "Uttar Pradesh"],
  ["05", "Uttarakhand"],
  ["19", "West Bengal"],
];

const NAMES = new Map(STATES);
export const stateName = (code: string) => NAMES.get(code) ?? "";

/** The state in a GSTIN, or "" when there isn't one. */
export const stateOf = (gstin: string) => (NAMES.has(gstin.slice(0, 2)) ? gstin.slice(0, 2) : "");

export const isGst = (currency: string) => currency === "INR";

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Checks the shape and the last character, which catches most typing mistakes. */
export function isGstin(value: string): boolean {
  if (!/^\d{2}[0-9A-Z]{13}$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = DIGITS.indexOf(value[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return DIGITS[(36 - (sum % 36)) % 36] === value[14];
}

/** CGST and SGST inside the state, IGST to or from another one. */
export function splitTax(tax: number, otherState: boolean) {
  if (otherState) return { cgst: 0, sgst: 0, igst: tax };
  const cgst = Math.ceil(tax / 2);
  return { cgst, sgst: tax - cgst, igst: 0 };
}

export const isUpiId = (value: string) => /^[\w.-]{2,255}@[a-zA-Z][a-zA-Z0-9]{1,63}$/.test(value);

/** What UPI apps read from a payment QR code. */
export function upiLink(upiId: string, payee: string, amount: number, note: string): string {
  const fields = { pa: upiId, pn: payee, am: (amount / 100).toFixed(2), cu: "INR", tn: note };
  const query = Object.entries(fields)
    .filter(([, value]) => value)
    // The "@" is left as it is, because some UPI apps don't decode it.
    .map(([key, value]) => `${key}=${encodeURIComponent(value).replace("%40", "@")}`);
  return `upi://pay?${query.join("&")}`;
}
