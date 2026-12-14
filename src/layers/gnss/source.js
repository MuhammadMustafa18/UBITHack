import { readResponseJsonCapped } from '../../sources/httpBody.js';

// A portable export (package.json): no i18n here. Failures stay English data;
// the Layers panel shows them translated.
const msg = (text) => text;

function retryDelay(raw, nowMs) {
  if (!raw) return null;
  const seconds = Number(raw);
  const ms = seconds * 1000;
  if (Number.isFinite(ms) && seconds > 0)
    return Math.min(3600000, Math.max(5000, ms));
  const at = Date.parse(raw);
  return Number.isFinite(at) && at > nowMs
    ? Math.min(3600000, Math.max(5000, at - nowMs))
    : null;
}

export function createAdsbGnssSource({
  fetchImpl = (...args) => globalThis.fetch(...args),
  now = () => Date.now(),
} = {}) {
  return {
    async getSnapshot({ latitude, longitude } = {}, { signal } = {}) {
      signal?.throwIfAborted();
      if (
        !Number.isFinite(latitude) ||
        Math.abs(latitude) > 90 ||
        !Number.isFinite(longitude) ||
        Math.abs(longitude) > 180
      )
        throw new TypeError(msg('GNSS integrity requires a view anchor'));
      const url = `/api/gnss-integrity?lat=${Math.round(latitude)}&lon=${Math.round(longitude)}`;
      const response = await fetchImpl(url, { signal });
      signal?.throwIfAborted();
      if (!response.ok) {
        const status = response.status;
        const rateLimited = status === 429;
        throw Object.assign(
          new Error(
            rateLimited
              ? msg('GNSS integrity rate limited')
              : msg('GNSS integrity feed unavailable') + ` (HTTP ${status})`,
          ),
          {
            status,
            retryAfterMs:
              retryDelay(response.headers?.get('Retry-After'), now()) ??
              (rateLimited ? 60000 : null),
            retryable: rateLimited || status >= 500,
          },
        );
      }
      const payload = await readResponseJsonCapped(
        response,
        8 * 1024 * 1024,
        signal,
      );
      if (!Array.isArray(payload?.rows))
        throw new TypeError(msg('Malformed GNSS integrity response'));
      if (
        !Number.isFinite(payload.ageMs) ||
        payload.ageMs < 0 ||
        !Number.isFinite(payload.fetchedAt) ||
        payload.fetchedAt <= 0
      )
        throw new TypeError(
          msg('GNSS integrity response has no observation time'),
        );
      return {
        rows: payload.rows,
        fetchedAt: payload.fetchedAt,
        ageMs: payload.ageMs,
        stale: payload.stale === true,
        classifier:
          typeof payload.classifier === 'string' ? payload.classifier : null,
      };
    },
  };
}
