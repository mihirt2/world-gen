import { describe, expect, it } from 'vitest';

import { getFeedbackServiceUrl } from './config';

describe('getFeedbackServiceUrl', () => {
  it('parses a valid service URL', () => {
    expect(
      getFeedbackServiceUrl({ NEXT_PUBLIC_FEEDBACK_SERVICE_URL: 'http://localhost:8084/' } as unknown as NodeJS.ProcessEnv)
    ).toBe(
      'http://localhost:8084'
    );
  });

  it('throws when the env var is missing', () => {
    expect(() => getFeedbackServiceUrl({} as unknown as NodeJS.ProcessEnv)).toThrow(
      'NEXT_PUBLIC_FEEDBACK_SERVICE_URL is not set'
    );
  });
});
