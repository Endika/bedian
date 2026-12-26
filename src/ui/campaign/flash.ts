let pending: string | null = null;

/** There is no state to hand over in a plain navigation, so the next page reads this once. */
export function setFlash(message: string): void {
  pending = message;
}

export function takeFlash(): string | null {
  const message = pending;
  pending = null;
  return message;
}
