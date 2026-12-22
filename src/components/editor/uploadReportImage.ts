export interface UploadedReportImage {
  url: string
  width: number
  height: number
}

export const REPORT_IMAGE_TYPES = ['image/png', 'image/jpeg']
export const REPORT_IMAGE_MAX_MB = 10

/** Checks a file before uploading; returns the message to show, or null when it is fine. */
export function reportImageProblem(file: File): string | null {
  if (!REPORT_IMAGE_TYPES.includes(file.type)) return `"${file.name}" is not a PNG or JPG image. Only PNG and JPG images can be added.`
  if (file.size > REPORT_IMAGE_MAX_MB * 1024 * 1024) return `"${file.name}" is too large. The maximum size is ${REPORT_IMAGE_MAX_MB} MB.`
  return null
}

/** Signed direct upload of a report image to Cloudinary, with progress (0-100). */
export async function uploadReportImage(file: File, onProgress?: (percent: number) => void): Promise<UploadedReportImage> {
  const problem = reportImageProblem(file)
  if (problem) throw new Error(problem)

  let sign: { signature: string; timestamp: number; folder: string; cloudName: string; apiKey: string }
  try {
    const res = await fetch('/api/reports/images/sign', { method: 'POST' })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body?.error || 'Could not prepare the upload.')
    sign = body
  } catch (err) {
    throw err instanceof Error ? err : new Error('Could not prepare the upload.')
  }

  const form = new FormData()
  form.append('file', file)
  form.append('api_key', sign.apiKey)
  form.append('timestamp', String(sign.timestamp))
  form.append('signature', sign.signature)
  form.append('folder', sign.folder)

  const result = await new Promise<{ secure_url: string; width: number; height: number }>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      if (xhr.status !== 200) return reject(new Error('The image could not be uploaded. Try again.'))
      try {
        resolve(JSON.parse(xhr.responseText))
      } catch {
        reject(new Error('The image could not be uploaded. Try again.'))
      }
    }
    xhr.onerror = () => reject(new Error('The image could not be uploaded. Check your connection and try again.'))
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${sign.cloudName}/image/upload`)
    xhr.send(form)
  })

  onProgress?.(100)
  return { url: result.secure_url, width: result.width, height: result.height }
}
