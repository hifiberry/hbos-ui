const collator = new Intl.Collator()

/** Compares two texts like `localeCompare`, many times faster in a long list. */
export const compareText = collator.compare

/**
 * A sorted copy of a list, for sort keys that take time to compute: each is
 * computed once per item instead of twice per comparison.
 *
 * @param items the list, which stays as it is
 * @param keyOf the sort key of an item
 * @param compare compares two items with their keys
 */
export function sortedByKey<T, K>(items: T[], keyOf: (item: T) => K, compare: (a: K, b: K, x: T, y: T) => number): T[] {
  return items
    .map((item) => ({ item, key: keyOf(item) }))
    .sort((a, b) => compare(a.key, b.key, a.item, b.item))
    .map(({ item }) => item)
}
