export interface DebouncedCall<TArgs extends unknown[]> {
  schedule: (...args: TArgs) => void;
  cancel: () => void;
}

export function createDebouncedCall<TArgs extends unknown[]>(
  callback: (...args: TArgs) => void,
  delayMs: number
): DebouncedCall<TArgs> {
  let timeout: ReturnType<typeof setTimeout> | null = null;

  return {
    schedule: (...args: TArgs) => {
      if (timeout) {
        clearTimeout(timeout);
      }
      timeout = setTimeout(() => {
        timeout = null;
        callback(...args);
      }, delayMs);
    },
    cancel: () => {
      if (timeout) {
        clearTimeout(timeout);
        timeout = null;
      }
    },
  };
}
