import { afterEach, describe, expect, it, vi } from "vitest";
import { createDebouncedCall } from "@/lib/debounce";

describe("createDebouncedCall", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("only invokes the final scheduled call", () => {
    vi.useFakeTimers();
    const callback = vi.fn();
    const debounced = createDebouncedCall(callback, 100);

    debounced.schedule("first");
    debounced.schedule("second");

    vi.advanceTimersByTime(100);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith("second");
  });

  it("cancels a pending call", () => {
    vi.useFakeTimers();
    const callback = vi.fn();
    const debounced = createDebouncedCall(callback, 100);

    debounced.schedule("first");
    debounced.cancel();
    vi.advanceTimersByTime(100);

    expect(callback).not.toHaveBeenCalled();
  });
});
