/** An amount of money from the API, in the currency's minor units. */
export interface Money {
  amountMinor: number;
  currency: string;
}

/** "$9.99", or "$10" for a whole amount; "¥500" for a currency without minor units. */
export function money({ amountMinor, currency }: Money) {
  const digits = new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const amount = amountMinor / 10 ** digits;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : digits,
  }).format(amount);
}
