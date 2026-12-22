'use client'

import { useState, type KeyboardEvent } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Link,
  List,
  ListItem,
  NumberField,
  Select,
  TextField,
  Textarea,
  useToast,
} from '@mdesign-solutions/ui'
import { ConfirmDeleteDialog, EditRow, EmptyCard, RowMenu } from './shared'

export interface PrLink {
  id: string
  title: string
  url: string
  description: string | null
  order: number
  sectionId: string
}
export interface PrSection {
  id: string
  name: string
  order: number
  links: PrLink[]
}

interface Props {
  sections: PrSection[]
  /** Admins and engineers manage sections and links; everyone else only reads them. */
  canManage: boolean
}

const byOrderThenTitle = (a: PrLink, b: PrLink) => a.order - b.order || a.title.localeCompare(b.title)

/** Error message from a failed API response. */
async function errorOf(res: Response, fallback: string) {
  const d = await res.json().catch(() => ({}))
  return (d as { error?: string }).error ?? fallback
}

// ── Link form fields ─────────────────────────────────────────────────────────
type LinkForm = { title: string; url: string; sectionId: string; description: string; order: string }
const emptyLinkForm = (sectionId: string): LinkForm => ({ title: '', url: '', sectionId, description: '', order: '0' })

function LinkFields({
  form,
  set,
  sections,
  autoFocus,
}: {
  form: LinkForm
  set: (f: keyof LinkForm, v: string) => void
  sections: PrSection[]
  autoFocus?: boolean
}) {
  return (
    <>
      <TextField label="Title" value={form.title} onChange={e => set('title', e.target.value)} placeholder="Title" autoFocus={autoFocus} />
      <TextField label="URL" type="url" value={form.url} onChange={e => set('url', e.target.value)} placeholder="https://…" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
        <Select
          label="Section"
          options={sections.map(s => ({ value: s.id, label: s.name }))}
          value={form.sectionId}
          onChange={e => set('sectionId', e.target.value)}
        />
        <NumberField
          label="Order"
          min={0}
          value={form.order === '' || Number.isNaN(parseInt(form.order)) ? null : parseInt(form.order)}
          onChange={v => set('order', v == null ? '' : String(v))}
        />
      </div>
      <Textarea label="Description" optional rows={3} value={form.description} onChange={e => set('description', e.target.value)} placeholder="Description…" />
    </>
  )
}

const linkBody = (f: LinkForm) => JSON.stringify({
  title: f.title.trim(),
  url: f.url.trim(),
  sectionId: f.sectionId,
  description: f.description.trim() || null,
  order: parseInt(f.order) || 0,
})

// ── Tab ──────────────────────────────────────────────────────────────────────
export default function ProfessionalRequestsTab({ sections: init, canManage }: Props) {
  const { toast } = useToast()
  const [sections, setSections] = useState<PrSection[]>(() =>
    init.map(s => ({ ...s, links: [...s.links].sort(byOrderThenTitle) })),
  )

  // New section
  const [addingSection, setAddingSection] = useState(false)
  const [newSectionName, setNewSectionName] = useState('')
  const [sectionError, setSectionError] = useState<string | null>(null)

  // Rename section (inline, in the section header)
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)

  // Add link: the id of the section whose add form is open
  const [addLinkAt, setAddLinkAt] = useState<string | null>(null)
  const [newLink, setNewLink] = useState<LinkForm>(emptyLinkForm(''))
  const [addLinkError, setAddLinkError] = useState<string | null>(null)

  // Edit link (inline row)
  const [editLinkId, setEditLinkId] = useState<string | null>(null)
  const [editLink, setEditLink] = useState<LinkForm>(emptyLinkForm(''))
  const [editLinkError, setEditLinkError] = useState<string | null>(null)

  const [saving, setSaving] = useState(false)
  const [deleteSection, setDeleteSection] = useState<{ id: string; name: string } | null>(null)
  const [deleteLink, setDeleteLink] = useState<{ id: string; name: string } | null>(null)

  /** Put a link in its section (removing any older copy of it) and keep the section sorted. */
  function placeLink(link: PrLink) {
    setSections(ss => ss.map(s => {
      const others = s.links.filter(l => l.id !== link.id)
      return { ...s, links: s.id === link.sectionId ? [...others, link].sort(byOrderThenTitle) : others }
    }))
  }

  // ── Sections ──
  async function addSection() {
    const name = newSectionName.trim()
    if (!name) return
    setSaving(true); setSectionError(null)
    try {
      const res = await fetch('/api/professional-requests/sections', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      })
      if (!res.ok) setSectionError(await errorOf(res, 'Could not add section'))
      else {
        const section: PrSection = await res.json()
        setSections(ss => [...ss, { ...section, links: [] }])
        setNewSectionName(''); setAddingSection(false)
        toast({ tone: 'success', title: 'Section added', message: section.name })
      }
    } catch { setSectionError('Network error') }
    setSaving(false)
  }

  async function renameSection(id: string) {
    const name = renameValue.trim()
    if (!name) return
    setSaving(true); setRenameError(null)
    try {
      const res = await fetch(`/api/professional-requests/sections/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      })
      if (!res.ok) setRenameError(await errorOf(res, 'Could not rename section'))
      else {
        const updated: { name: string } = await res.json()
        setSections(ss => ss.map(s => s.id === id ? { ...s, name: updated.name } : s))
        setRenameId(null)
        toast({ tone: 'success', title: 'Section renamed' })
      }
    } catch { setRenameError('Network error') }
    setSaving(false)
  }

  async function confirmDeleteSection(id: string) {
    try {
      const res = await fetch(`/api/professional-requests/sections/${id}`, { method: 'DELETE' })
      if (res.ok) {
        setSections(ss => ss.filter(s => s.id !== id))
        if (addLinkAt === id) setAddLinkAt(null)
        toast({ tone: 'success', title: 'Section deleted' })
      } else {
        toast({ tone: 'danger', title: 'Could not delete section', message: await errorOf(res, '') || undefined })
      }
    } catch {
      toast({ tone: 'danger', title: 'Could not delete section', message: 'Network error' })
    }
    setDeleteSection(null)
  }

  // ── Links ──
  function openAddLink(sectionId: string) {
    setNewLink(emptyLinkForm(sectionId)); setAddLinkError(null); setAddLinkAt(sectionId)
  }

  async function addLink() {
    if (!newLink.title.trim() || !newLink.url.trim()) return
    setSaving(true); setAddLinkError(null)
    try {
      const res = await fetch('/api/professional-requests/links', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: linkBody(newLink),
      })
      if (!res.ok) setAddLinkError(await errorOf(res, 'Could not add link'))
      else {
        const link: PrLink = await res.json()
        placeLink(link); setAddLinkAt(null)
        toast({ tone: 'success', title: 'Link added', message: link.title })
      }
    } catch { setAddLinkError('Network error') }
    setSaving(false)
  }

  async function saveLink(id: string) {
    if (!editLink.title.trim() || !editLink.url.trim()) return
    setSaving(true); setEditLinkError(null)
    try {
      const res = await fetch(`/api/professional-requests/links/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: linkBody(editLink),
      })
      if (!res.ok) setEditLinkError(await errorOf(res, 'Could not save link'))
      else {
        placeLink(await res.json()); setEditLinkId(null)
        toast({ tone: 'success', title: 'Link saved' })
      }
    } catch { setEditLinkError('Network error') }
    setSaving(false)
  }

  async function confirmDeleteLink(id: string) {
    try {
      const res = await fetch(`/api/professional-requests/links/${id}`, { method: 'DELETE' })
      if (res.ok) {
        setSections(ss => ss.map(s => ({ ...s, links: s.links.filter(l => l.id !== id) })))
        toast({ tone: 'success', title: 'Link deleted' })
      } else {
        toast({ tone: 'danger', title: 'Could not delete link' })
      }
    } catch {
      toast({ tone: 'danger', title: 'Could not delete link', message: 'Network error' })
    }
    setDeleteLink(null)
  }

  // ── Render pieces ──
  const linkRow = (link: PrLink) => editLinkId === link.id ? (
    <EditRow key={link.id}>
      <LinkFields form={editLink} set={(f, v) => setEditLink(p => ({ ...p, [f]: v }))} sections={sections} />
      {editLinkError && <Alert tone="danger">{editLinkError}</Alert>}
      <div className="flex gap-2">
        <Button
          size="sm"
          iconStart="check"
          onClick={() => saveLink(link.id)}
          loading={saving}
          disabled={saving || !editLink.title.trim() || !editLink.url.trim()}
        >
          {saving ? 'Saving…' : 'Save'}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => { setEditLinkId(null); setEditLinkError(null) }}>Cancel</Button>
      </div>
    </EditRow>
  ) : (
    <ListItem
      key={link.id}
      title={link.title}
      description={
        <span className="flex min-w-0 flex-col gap-1">
          <span className="block min-w-0 truncate">
            <Link href={link.url} external>{link.url}</Link>
          </span>
          {link.description && <span style={{ whiteSpace: 'pre-wrap' }}>{link.description}</span>}
        </span>
      }
      actions={canManage ? (
        <RowMenu
          name={link.title}
          onEdit={() => {
            setEditLinkId(link.id)
            setEditLink({ title: link.title, url: link.url, sectionId: link.sectionId, description: link.description ?? '', order: String(link.order) })
            setEditLinkError(null)
          }}
          onDelete={() => setDeleteLink({ id: link.id, name: link.title })}
        />
      ) : undefined}
    />
  )

  const addLinkCard = (
    <Card title="Add link">
      <div className="flex flex-col gap-3">
        <LinkFields form={newLink} set={(f, v) => setNewLink(p => ({ ...p, [f]: v }))} sections={sections} autoFocus />
        {addLinkError && <Alert tone="danger">{addLinkError}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => { setAddLinkAt(null); setAddLinkError(null) }}>Cancel</Button>
          <Button
            variant="primary"
            iconStart="plus"
            onClick={addLink}
            loading={saving}
            disabled={saving || !newLink.title.trim() || !newLink.url.trim()}
          >
            {saving ? 'Adding…' : 'Add link'}
          </Button>
        </div>
      </div>
    </Card>
  )

  const deletingSection = deleteSection ? sections.find(s => s.id === deleteSection.id) : undefined
  const deletingLinkCount = deletingSection?.links.length ?? 0

  return (
    <div className="flex flex-col gap-6">
      {/* New section */}
      {canManage && (addingSection ? (
        <Card title="New section">
          <div className="flex flex-col gap-3">
            <TextField
              label="Section name"
              value={newSectionName}
              onChange={e => setNewSectionName(e.target.value)}
              onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); addSection() } }}
              placeholder="e.g. Access requests"
              autoFocus
            />
            {sectionError && <Alert tone="danger">{sectionError}</Alert>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => { setAddingSection(false); setSectionError(null); setNewSectionName('') }}>Cancel</Button>
              <Button variant="primary" iconStart="plus" onClick={addSection} loading={saving} disabled={saving || !newSectionName.trim()}>
                Add section
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div>
          <Button variant="primary" iconStart="plus" onClick={() => { setAddingSection(true); setSectionError(null) }}>Add section</Button>
        </div>
      ))}

      {sections.length === 0 && (
        canManage
          ? <EmptyCard title="No sections yet">Add a section, then add links to it.</EmptyCard>
          : <EmptyCard title="Nothing here yet">Professional request links will appear here once they’re added.</EmptyCard>
      )}

      {sections.map(section => (
        <section key={section.id} className="flex flex-col gap-2" aria-label={section.name}>
          {renameId === section.id ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-end gap-2">
                <TextField
                  className="min-w-0 flex-1"
                  label="Section name"
                  size="sm"
                  value={renameValue}
                  onChange={e => setRenameValue(e.target.value)}
                  onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                    if (e.key === 'Enter') { e.preventDefault(); renameSection(section.id) }
                    if (e.key === 'Escape') setRenameId(null)
                  }}
                  autoFocus
                />
                <Button size="sm" iconStart="check" onClick={() => renameSection(section.id)} loading={saving} disabled={saving || !renameValue.trim()}>
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setRenameId(null); setRenameError(null) }}>Cancel</Button>
              </div>
              {renameError && <Alert tone="danger">{renameError}</Alert>}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="heading-sm" style={{ color: 'var(--ink)', margin: 0 }}>{section.name}</h2>
                <Badge>{`${section.links.length} link${section.links.length !== 1 ? 's' : ''}`}</Badge>
              </div>
              {canManage && (
                <div className="flex items-center gap-1">
                  {addLinkAt !== section.id && (
                    <Button size="sm" variant="ghost" iconStart="plus" onClick={() => openAddLink(section.id)} aria-label={`Add link to ${section.name}`}>
                      Add link
                    </Button>
                  )}
                  <RowMenu
                    name={section.name}
                    editLabel="Rename section"
                    deleteLabel="Delete section"
                    onEdit={() => { setRenameId(section.id); setRenameValue(section.name); setRenameError(null) }}
                    onDelete={() => setDeleteSection({ id: section.id, name: section.name })}
                  />
                </div>
              )}
            </div>
          )}

          {addLinkAt === section.id && addLinkCard}

          {section.links.length > 0 ? (
            <List label={`${section.name} links`}>{section.links.map(linkRow)}</List>
          ) : addLinkAt !== section.id && (
            <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>No links in this section yet.</p>
          )}
        </section>
      ))}

      <ConfirmDeleteDialog
        target={deleteSection}
        title="Delete this section?"
        confirmLabel="Delete section"
        description={deleteSection
          ? `“${deleteSection.name}”${deletingLinkCount > 0 ? ` and its ${deletingLinkCount} link${deletingLinkCount !== 1 ? 's' : ''}` : ''} will be permanently deleted. This can’t be undone.`
          : undefined}
        onClose={() => setDeleteSection(null)}
        onConfirm={confirmDeleteSection}
      />
      <ConfirmDeleteDialog
        target={deleteLink}
        title="Delete this link?"
        confirmLabel="Delete link"
        onClose={() => setDeleteLink(null)}
        onConfirm={confirmDeleteLink}
      />
    </div>
  )
}
