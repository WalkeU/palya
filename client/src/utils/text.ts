/**
 * Case- and accent-insensitive key ("Kovács " == "kovacs"), used to group
 * inventory holders and for search. Keep in sync with holderKey() in
 * server/src/repositories/inventory.ts.
 */
export function normalize(s: string): string {
  return s
    .trim()
    .toLocaleLowerCase("hu-HU")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}
