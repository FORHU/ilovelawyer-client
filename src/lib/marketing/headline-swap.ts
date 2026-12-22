/** How the landing hero changes headline, in seconds. The outgoing headline is gone before the
 * incoming one starts to rise, so two headlines are never readable at once. With reduced motion
 * the change is instant. */
export function headlineSwap(reduced: boolean) {
  const time = reduced ? 0 : 1;
  return {
    out: { duration: 0.4 * time },
    in: { delay: 0.4 * time, duration: 0.9 * time },
  };
}
