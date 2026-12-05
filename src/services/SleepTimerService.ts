/** Device-wide bedtime timer. The player checks `isExpired()` while playing. */
let endsAt: number | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const SleepTimerService = {
  start(minutes: number): void {
    endsAt = Date.now() + minutes * 60_000;
    emit();
  },
  cancel(): void {
    endsAt = null;
    emit();
  },
  getEndsAt: (): number | null => endsAt,
  /** True once the timer has run out; consuming it clears the timer. */
  consumeIfExpired(): boolean {
    if (endsAt != null && Date.now() >= endsAt) {
      endsAt = null;
      emit();
      return true;
    }
    return false;
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};
