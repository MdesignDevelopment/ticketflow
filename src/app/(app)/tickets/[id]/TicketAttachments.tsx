'use client'

import { useState, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Card, Dialog, FileDrop, formatBytes, useToast, type DropFile } from '@mdesign-solutions/ui'

interface Attachment {
  id: string
  fileName: string
  fileUrl: string
  publicId: string | null
  fileSize: number | null
  mimeType: string | null
  createdAt: string
}

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
const MAX_MB = 10

/**
 * edit: the drop zone is open (open tickets).
 * compact: solved, files can still be added until it closes; a button instead of the drop zone.
 * readonly: closed; the images can be viewed, nothing is added or deleted.
 */
export type AttachmentsMode = 'edit' | 'compact' | 'readonly'

export default function TicketAttachments({
  ticketId,
  initialAttachments,
  mode = 'edit',
}: {
  ticketId: string
  initialAttachments: Attachment[]
  mode?: AttachmentsMode
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [attachments, setAttachments] = useState(initialAttachments)
  const [uploading, setUploading] = useState(false)
  // The file being uploaded (with progress) or the last one that failed (with its error).
  const [current, setCurrent] = useState<DropFile | null>(null)
  const [lightbox, setLightbox] = useState<Attachment | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Attachment | null>(null)
  const pickRef = useRef<HTMLInputElement>(null)
  const canAdd = mode !== 'readonly'

  const uploadFile = useCallback(async (file: File) => {
    setCurrent(null)

    if (!ALLOWED_TYPES.includes(file.type)) {
      setCurrent({ name: file.name, size: file.size, error: 'Only PNG, JPG, GIF and WebP images are allowed.' })
      return
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setCurrent({ name: file.name, size: file.size, error: `File is too large. Maximum size is ${MAX_MB}MB.` })
      return
    }

    setUploading(true)
    setCurrent({ name: file.name, size: file.size, progress: 0 })

    try {
      // 1. Get signed upload params from our API
      const signRes = await fetch('/api/attachments/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketId }),
      })
      const { signature, timestamp, folder, cloudName, apiKey } = await signRes.json()

      // 2. Upload directly to Cloudinary with auto quality optimisation
      const formData = new FormData()
      formData.append('file', file)
      formData.append('api_key', apiKey)
      formData.append('timestamp', String(timestamp))
      formData.append('signature', signature)
      formData.append('folder', folder)
      formData.append('quality', 'auto')
      formData.append('fetch_format', 'auto')

      const xhr = new XMLHttpRequest()
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const progress = Math.round(e.loaded / e.total * 100)
          setCurrent({ name: file.name, size: file.size, progress })
        }
      }

      const uploadResult = await new Promise<{ secure_url: string; public_id: string; bytes: number }>((resolve, reject) => {
        xhr.onload = () => xhr.status === 200 ? resolve(JSON.parse(xhr.responseText)) : reject(new Error('Upload failed'))
        xhr.onerror = () => reject(new Error('Upload failed'))
        xhr.open('POST', `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`)
        xhr.send(formData)
      })

      // 3. Save record to DB
      const saveRes = await fetch('/api/attachments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketId,
          fileName: file.name,
          fileUrl: uploadResult.secure_url,
          publicId: uploadResult.public_id,
          fileSize: uploadResult.bytes,
          mimeType: file.type,
        }),
      })
      const attachment = await saveRes.json()
      setAttachments(a => [...a, attachment])
      setCurrent(null)
      toast({ tone: 'success', title: 'Image uploaded', message: file.name })
      router.refresh()
    } catch (err) {
      setCurrent({ name: file.name, size: file.size, error: err instanceof Error ? err.message : 'Upload failed' })
    } finally {
      setUploading(false)
    }
  }, [ticketId, router, toast])

  // Drop or browse (FileDrop): one file at a time, as before
  const onFiles = useCallback((files: File[]) => {
    const file = files[0]
    if (file) uploadFile(file)
  }, [uploadFile])

  // Paste from clipboard
  const onPaste = useCallback((e: React.ClipboardEvent) => {
    if (!canAdd) return
    const file = Array.from(e.clipboardData.files)[0]
    if (file) uploadFile(file)
  }, [uploadFile, canAdd])

  const handleDelete = async (att: Attachment) => {
    setDeleting(att.id)
    const res = await fetch(`/api/attachments/${att.id}`, { method: 'DELETE' })
    setAttachments(a => a.filter(x => x.id !== att.id))
    setConfirmDelete(null)
    setDeleting(null)
    // Close lightbox if the deleted image was open
    if (lightbox?.id === att.id) setLightbox(null)
    if (res.ok) toast({ tone: 'success', title: 'Image deleted', message: att.fileName })
    else toast({ tone: 'danger', title: 'Image not deleted', message: `${att.fileName} could not be removed.` })
    router.refresh()
  }

  // Force direct download via Cloudinary's fl_attachment flag
  const downloadUrl = (url: string, fileName: string) =>
    url.replace('/upload/', `/upload/fl_attachment:${fileName.replace(/\.[^.]+$/, '').replace(/[^a-z0-9]/gi, '_')}/`)

  const thumbUrl = (url: string) =>
    url.replace('/upload/', '/upload/w_200,h_150,c_fill,q_auto,f_auto/')

  const empty = attachments.length === 0
  const emptyText = mode === 'readonly'
    ? 'No files were attached.'
    : mode === 'compact' ? 'Nothing was attached. You can still add files until the ticket closes.' : null

  return (
    <div onPaste={onPaste}>
      <Card
        title={`Attachments${attachments.length > 0 ? ` (${attachments.length})` : ''}`}
        titleAs="h2"
        actions={mode === 'edit' && empty ? <span className="body-sm" style={{ color: 'var(--ink-muted)' }}>None yet</span> : undefined}
      >
        <div className="flex flex-col gap-4">
          {empty && emptyText && <p className="body-ui" style={{ color: 'var(--ink-muted)', margin: 0 }}>{emptyText}</p>}
          {attachments.length > 0 && (
            <ul className="flex flex-wrap gap-2" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {attachments.map(att => (
                <li key={att.id}>
                  <button
                    type="button"
                    onClick={() => setLightbox(att)}
                    aria-label={`Open ${att.fileName}`}
                    title={att.fileName}
                    className="block w-20 h-20 overflow-hidden cursor-pointer hover:opacity-80"
                    style={{ padding: 0, border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)', background: 'var(--surface-200)' }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary serves its own transformed thumbnails */}
                    <img src={thumbUrl(att.fileUrl)} alt="" className="w-full h-full object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {mode === 'edit' && (
            <FileDrop
              accept={ALLOWED_TYPES.join(',')}
              multiple={false}
              disabled={uploading}
              dropText="Drop an image here"
              browseText="browse"
              hint={`PNG, JPG, GIF or WebP, up to ${MAX_MB} MB. You can also paste a screenshot.`}
              files={current ? [current] : []}
              onFiles={onFiles}
              onRemove={uploading ? undefined : () => setCurrent(null)}
            />
          )}

          {mode === 'compact' && (
            <div className="flex flex-col gap-2 items-start">
              <input
                ref={pickRef}
                type="file"
                accept={ALLOWED_TYPES.join(',')}
                hidden
                onChange={e => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) uploadFile(file)
                }}
              />
              <Button variant="secondary" size="sm" iconStart="upload" loading={uploading} onClick={() => pickRef.current?.click()}>
                Add an image
              </Button>
              {current?.error && <p className="body-sm" role="alert" style={{ color: 'var(--status-no)', margin: 0 }}>{current.error}</p>}
            </div>
          )}
        </div>
      </Card>

      {/* Lightbox (hidden while its delete confirmation is open, shown again on Cancel) */}
      <Dialog
        open={!!lightbox && !confirmDelete}
        size="lg"
        title={<span className="font-mono">{lightbox?.fileName}</span>}
        description={lightbox?.fileSize ? formatBytes(lightbox.fileSize) : undefined}
        onClose={() => setLightbox(null)}
        closeLabel="Close"
        footer={lightbox && (
          <>
            <Button variant="secondary" onClick={() => setLightbox(null)}>
              Close
            </Button>
            {canAdd && (
              <Button variant="danger" iconStart="trash-2" onClick={() => setConfirmDelete(lightbox)}>
                Delete
              </Button>
            )}
            <Button variant="primary" iconStart="download" href={downloadUrl(lightbox.fileUrl, lightbox.fileName)}>
              Download
            </Button>
          </>
        )}
      >
        {lightbox && (
          // eslint-disable-next-line @next/next/no-img-element -- full-size Cloudinary image
          <img
            src={lightbox.fileUrl}
            alt={lightbox.fileName}
            className="block mx-auto max-w-full object-contain"
            style={{ maxHeight: '65vh', borderRadius: 'var(--radius-sm)' }}
          />
        )}
      </Dialog>

      {/* Delete confirmation */}
      <Dialog
        open={!!confirmDelete}
        size="sm"
        title="Delete this image?"
        description={confirmDelete && <><span className="font-mono">{confirmDelete.fileName}</span> will be permanently removed from Cloudinary.</>}
        onClose={() => { if (!deleting) setConfirmDelete(null) }}
        footer={confirmDelete && (
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(null)} disabled={deleting === confirmDelete.id}>
              Cancel
            </Button>
            <Button
              variant="danger"
              iconStart="trash-2"
              onClick={() => handleDelete(confirmDelete)}
              loading={deleting === confirmDelete.id}
            >
              Delete image
            </Button>
          </>
        )}
      />
    </div>
  )
}
