import { COUNTRY_CODES } from "@rental/shared";

export interface CodeOption {
  code: string;
  name: string;
}

function options(codes: readonly string[], type: "region" | "currency"): CodeOption[] {
  const names = new Intl.DisplayNames(["en"], { type });
  return codes
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export const countryOptions = () => options(COUNTRY_CODES, "region");
export const currencyOptions = () => options(Intl.supportedValuesOf("currency"), "currency");

export const countryName = (code: string | null) =>
  code ? (new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code) : null;

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(new Date(iso));
