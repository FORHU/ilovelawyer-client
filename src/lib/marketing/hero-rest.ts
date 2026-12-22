/** How many times the landing hero changes case by itself on a phone before it comes to rest. */
export const PHONE_AUTO_CHANGES = 2;

/** Whether the hero has come to rest: no more drifting papers, no more cases changing by themselves.
 * A phone has no room for the pause button a desktop has, so there it stops on its own, once the last
 * change (`pending` until its photo is up) has been made. A visitor can still pick a case. */
export function heroAtRest(mob: boolean, autoChanges: number, pending: number | null): boolean {
  return mob && autoChanges >= PHONE_AUTO_CHANGES && pending === null;
}
