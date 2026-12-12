/** Vrai si l'appli est affichée à l'intérieur d'un autre site (cadre caché) : on refuse alors de s'afficher. */
export function isFramed(w: { top?: unknown; self?: unknown } | undefined = (globalThis as any).window): boolean {
  if (!w) return false;
  try {
    return w.top !== w.self;
  } catch {
    return true;
  }
}
