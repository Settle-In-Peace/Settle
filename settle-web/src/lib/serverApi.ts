import { API_URL } from './apiUrl';

const IS_LOCAL_API = /^https?:\/\/(localhost|127\.)/.test(API_URL);

/** Public ISR pages should fail loudly in production rather than render a
 * false empty directory during an API outage. Local development builds are
 * the exception: they must still compile when the API is not running. */
export function throwUnlessLocalApi(error: unknown) {
  if (!IS_LOCAL_API) throw error;
}
