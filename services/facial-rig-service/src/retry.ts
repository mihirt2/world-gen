export async function withRetries<T>(
  attempt: () => Promise<T>,
  retries: number
): Promise<T> {
  let lastError: unknown;
  for (let index = 0; index <= retries; index += 1) {
    try {
      return await attempt();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
