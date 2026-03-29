export function getFeedbackServiceUrl(env: NodeJS.ProcessEnv = process.env): string {
  const value = env.NEXT_PUBLIC_FEEDBACK_SERVICE_URL?.trim();
  if (!value) {
    throw new Error('NEXT_PUBLIC_FEEDBACK_SERVICE_URL is not set');
  }

  const url = new URL(value);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('NEXT_PUBLIC_FEEDBACK_SERVICE_URL must use http or https');
  }

  return url.toString().replace(/\/+$/, '');
}
