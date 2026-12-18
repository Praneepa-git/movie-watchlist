export class ApiError extends Error {
  constructor(message, { code = 'HTTP_ERROR', status = null, cause } = {}) {
    super(message, { cause })
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

export function isRequestCancelled(error, signal) {
  return signal?.aborted || error?.name === 'AbortError'
}

function httpError(status, payload) {
  const message = payload?.success === false && typeof payload.message === 'string'
    && payload.message.trim()
    ? payload.message
    : `Movie service request failed (HTTP ${status}). Please try again.`

  return new ApiError(message, { status })
}

/** Share JSON/error handling and relative URLs across the dev proxy and production origin. */
export async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' }
  const options = { method, headers, signal }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(body)
  }

  let response

  try {
    response = await fetch(`/api${path}`, options)
  } catch (error) {
    // Cancellation is control flow for callers, not a connection failure to display.
    if (isRequestCancelled(error, signal)) throw error

    throw new ApiError('Unable to reach the movie service. Check your connection and try again.', {
      code: 'NETWORK_ERROR',
      cause: error,
    })
  }

  let payload

  try {
    payload = await response.json()
  } catch (error) {
    if (isRequestCancelled(error, signal)) throw error

    // A stopped backend can produce a non-JSON proxy error instead of our API envelope.
    if (!response.ok) throw httpError(response.status)

    throw new ApiError(
      error instanceof SyntaxError
        ? 'The movie service returned invalid JSON. Please try again.'
        : 'The movie service response could not be received. Please try again.',
      {
        code: error instanceof SyntaxError ? 'INVALID_RESPONSE' : 'NETWORK_ERROR',
        status: response.status,
        cause: error,
      },
    )
  }

  if (!response.ok) throw httpError(response.status, payload)

  if (!response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    throw new ApiError('The movie service returned an unexpected response. Please try again.', {
      code: 'INVALID_RESPONSE',
      status: response.status,
    })
  }

  return payload
}
