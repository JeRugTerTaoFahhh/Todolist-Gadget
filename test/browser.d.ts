/** The part of the browser that web/api.ts needs when a test imports it. */
declare const localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }
