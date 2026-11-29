const PROVIDER_REQUEST_TIMEOUT_MS = 10_000

/** Combines stale-request cancellation with a bounded provider timeout. */
export function createProviderRequestSignal(signal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(PROVIDER_REQUEST_TIMEOUT_MS)
  return signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal
}
