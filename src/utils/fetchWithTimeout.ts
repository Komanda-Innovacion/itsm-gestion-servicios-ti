/**
 * Wrapper for fetch with a timeout.
 * @param url The URL to fetch.
 * @param options Fetch options including timeout.
 * @param timeout Timeout in milliseconds. Defaults to 10000ms (10 seconds).
 */
export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeout: number = 10000
): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);

  const response = await fetch(url, {
    ...options,
    signal: controller.signal,
  });

  clearTimeout(id);
  return response;
}
