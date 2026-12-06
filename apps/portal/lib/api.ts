// Helpers for calling the Filekit APIs with $fetch.

export function isAbortError(err: any): boolean {
  return err?.name === 'AbortError' || err?.cause?.name === 'AbortError'
}

// FastAPI returns { detail: "..." } for 4xx errors; fall back to a generic message.
export function apiErrorMessage(err: any, fallback = 'Could not reach the service. Please try again.'): string {
  const detail = err?.data?.detail
  if (typeof detail === 'string')
    return detail
  if (err?.response)
    return `Request failed (${err.response.status}).`
  return fallback
}

// For requests made with responseType: 'blob', the error body arrives as a Blob.
export async function blobApiErrorMessage(err: any, fallback?: string): Promise<string> {
  if (err?.data instanceof Blob) {
    try {
      const detail = JSON.parse(await err.data.text())?.detail
      if (typeof detail === 'string')
        return detail
    }
    catch {}
  }
  return apiErrorMessage(err, fallback)
}
