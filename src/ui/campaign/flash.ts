let pending: string | null = null;

/** A message for the next page to say once; there is no state to hand over in a plain navigation. */
export function setFlash(message: string): void {
  pending = message;
}

export function takeFlash(): string | null {
  const message = pending;
  pending = null;
  return message;
}
