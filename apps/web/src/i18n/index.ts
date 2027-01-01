import { en } from "./en";
import { hi } from "./hi";
import { mr } from "./mr";
import type { Locale, MessageKey } from "./types";

const DICTS: Record<Locale, Partial<Record<MessageKey, string>>> = { en, hi, mr };

export type LocaleOption = {
  code: Locale;
  labelKey: MessageKey;
  /** False until native-speaker and pharmacist review is complete. */
  reviewed: boolean;
};

export const LOCALE_OPTIONS: LocaleOption[] = [
  { code: "en", labelKey: "lang.en", reviewed: true },
  { code: "hi", labelKey: "lang.hi", reviewed: false },
  { code: "mr", labelKey: "lang.mr", reviewed: false },
];

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "hi" || value === "mr";
}

/** Looks up a message by id with automatic fallback to English for missing or empty strings. */
export function t(key: MessageKey, locale: Locale = "en", vars?: Record<string, string | number>): string {
  const localized = DICTS[locale]?.[key];
  const template = localized && localized.trim().length > 0 ? localized : en[key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

export type { Locale, MessageKey };
