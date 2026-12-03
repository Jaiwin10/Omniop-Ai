/** Full-page navigation (a seam tests can replace; jsdom cannot navigate). */
export function goTo(path: string): void {
  window.location.assign(path);
}
