'use client'

import { useState, type KeyboardEvent } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  IconButton,
  Link,
  List,
  ListItem,
  NumberField,
  Select,
  Tabs,
  TextField,
  Textarea,
  tabPanelProps,
  useToast,
} from '@mdesign-solutions/ui'
import type { Tab } from './tabs'
import { ConfirmDeleteDialog, EditRow, EmptyCard, RowMenu, truncate } from './shared'
import ProfessionalRequestsTab, { type PrSection } from './ProfessionalRequestsTab'
import { DEFAULT_DOC_SECTION, DOC_SECTIONS, docSection, groupDocsBySection } from '@/lib/doc-sections'


interface NameItem { id: string; name: string }
interface IssueTopic { id: string; name: string; description: string | null }
interface SolutionTopic { id: string; name: string; description: string | null }
interface Solution { id: string; title: string; description: string | null; category: string | null; createdBy: { name: string }; _count: { tickets: number } }
interface DocLink { id: string; title: string; url: string; section: string | null; description: string | null; order: number }

interface Props {
  issueTopics: IssueTopic[]
  popZones: NameItem[]
  partners: NameItem[]
  solutionTopics: SolutionTopic[]
  solutions: Solution[]
  docLinks: DocLink[]
  professionalRequests: PrSection[]
  /** The tab to open first (from ?tab=); Issues when absent. */
  initialTab?: Tab
}

const TABS_ID = 'library-tabs'
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)

/** Delete via API, show a toast, and drop the row on success. */
function useDelete<T extends { id: string }>(apiBase: string, noun: string, setItems: (fn: (s: T[]) => T[]) => void) {
  const { toast } = useToast()
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null)
  async function confirm(id: string) {
    try {
      const res = await fetch(`${apiBase}/${id}`, { method: 'DELETE' })
      if (res.ok) {
        setItems(s => s.filter(x => x.id !== id))
        toast({ tone: 'success', title: `${noun} deleted` })
      } else {
        toast({ tone: 'danger', title: `Could not delete ${noun.toLowerCase()}` })
      }
    } catch {
      toast({ tone: 'danger', title: `Could not delete ${noun.toLowerCase()}`, message: 'Network error' })
    }
    setTarget(null)
  }
  return { target, setTarget, confirm }
}

// ── Simple list (Pop Zones / Partners) ──────────────────────────────────────
function SimpleList({ items: init, apiBase, noun }: { items: NameItem[]; apiBase: string; noun: string }) {
  const { toast } = useToast()
  const [items, setItems] = useState(init)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const del = useDelete<NameItem>(apiBase, noun, setItems)
  const lower = noun.toLowerCase()

  async function add() {
    if (!newName.trim()) return
    setAdding(true)
    try {
      const res = await fetch(apiBase, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: newName.trim() }) })
      if (res.ok) {
        const item = await res.json()
        setItems(s => [...s, item].sort(byName))
        toast({ tone: 'success', title: `${noun} added`, message: item.name })
      } else {
        toast({ tone: 'danger', title: `Could not add ${lower}` })
      }
    } catch {
      toast({ tone: 'danger', title: `Could not add ${lower}`, message: 'Network error' })
    }
    setNewName(''); setAdding(false)
  }

  async function save(id: string) {
    try {
      const res = await fetch(`${apiBase}/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: editName.trim() }) })
      if (res.ok) {
        const item = await res.json()
        setItems(s => s.map(x => x.id === id ? item : x).sort(byName))
        toast({ tone: 'success', title: `${noun} saved` })
      } else {
        toast({ tone: 'danger', title: `Could not save ${lower}` })
      }
    } catch {
      toast({ tone: 'danger', title: `Could not save ${lower}`, message: 'Network error' })
    }
    setEditId(null)
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Add row */}
      <div className="flex items-end gap-2">
        <TextField
          className="min-w-0 flex-1"
          label={`New ${lower}`}
          value={newName}
          onChange={e => setNewName(e.target.value)}
          onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
          placeholder="Add new…"
        />
        <Button variant="primary" iconStart="plus" onClick={add} loading={adding} disabled={adding || !newName.trim()}>
          Add
        </Button>
      </div>

      {/* List */}
      {items.length === 0 ? (
        <EmptyCard title={`No ${lower}s yet`}>Add one above.</EmptyCard>
      ) : (
        <List label={`${noun}s`}>
          {items.map(item => editId === item.id ? (
            <EditRow key={item.id}>
              <div className="flex items-end gap-2">
                <TextField
                  className="min-w-0 flex-1"
                  label="Name"
                  size="sm"
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') save(item.id) }}
                  autoFocus
                />
                <Button size="sm" iconStart="check" onClick={() => save(item.id)}>Save</Button>
                <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>Cancel</Button>
              </div>
            </EditRow>
          ) : (
            <ListItem
              key={item.id}
              title={item.name}
              actions={
                <RowMenu
                  name={item.name}
                  onEdit={() => { setEditId(item.id); setEditName(item.name) }}
                  onDelete={() => del.setTarget({ id: item.id, name: item.name })}
                />
              }
            />
          ))}
        </List>
      )}

      <ConfirmDeleteDialog
        target={del.target}
        title={`Delete this ${lower}?`}
        confirmLabel={`Delete ${lower}`}
        onClose={() => del.setTarget(null)}
        onConfirm={del.confirm}
      />
    </div>
  )
}

// ── Topic list with name + description (Issue topics / Solution topics) ──────
type TopicKind = 'issue' | 'solution'

function useTopicCrud(kind: TopicKind, init: { id: string; name: string; description: string | null }[]) {
  const { toast } = useToast()
  const apiBase = kind === 'issue' ? '/api/settings/issues' : '/api/settings/solutiontopics'
  const noun = kind === 'issue' ? 'Issue topic' : 'Solution topic'
  const [items, setItems] = useState(init)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [adding, setAdding] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const del = useDelete(apiBase, noun, setItems)

  async function add() {
    if (!newName.trim()) return
    setAdding(true)
    try {
      const res = await fetch(apiBase, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim() || null }),
      })
      if (res.ok) {
        const item = await res.json()
        setItems(s => [...s, item].sort(byName))
        toast({ tone: 'success', title: `${noun} added`, message: item.name })
      } else {
        toast({ tone: 'danger', title: `Could not add ${noun.toLowerCase()}` })
      }
    } catch {
      toast({ tone: 'danger', title: `Could not add ${noun.toLowerCase()}`, message: 'Network error' })
    }
    setNewName(''); setNewDesc(''); setAdding(false)
  }

  async function save(id: string) {
    try {
      const res = await fetch(`${apiBase}/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName.trim(), description: editDesc.trim() || null }),
      })
      if (res.ok) {
        const item = await res.json()
        setItems(s => s.map(x => x.id === id ? item : x).sort(byName))
        toast({ tone: 'success', title: `${noun} saved` })
      } else {
        toast({ tone: 'danger', title: `Could not save ${noun.toLowerCase()}` })
      }
    } catch {
      toast({ tone: 'danger', title: `Could not save ${noun.toLowerCase()}`, message: 'Network error' })
    }
    setEditId(null)
  }

  function startEdit(item: { id: string; name: string; description: string | null }) {
    setEditId(item.id); setEditName(item.name); setEditDesc(item.description ?? '')
  }

  return {
    noun, items, newName, setNewName, newDesc, setNewDesc, adding, add,
    editId, setEditId, editName, setEditName, editDesc, setEditDesc, save, startEdit,
    expanded, setExpanded, del,
  }
}

type TopicCrud = ReturnType<typeof useTopicCrud>

function TopicAddCard({ crud, title, descLabel, descPlaceholder }: { crud: TopicCrud; title: string; descLabel: string; descPlaceholder: string }) {
  return (
    <Card title={title}>
      <div className="flex flex-col gap-3">
        <TextField label="Topic name" value={crud.newName} onChange={e => crud.setNewName(e.target.value)} placeholder="Topic name…" />
        <Textarea
          label={descLabel}
          optional
          rows={3}
          value={crud.newDesc}
          onChange={e => crud.setNewDesc(e.target.value)}
          placeholder={descPlaceholder}
        />
        <div className="flex justify-end">
          <Button variant="primary" iconStart="plus" onClick={crud.add} loading={crud.adding} disabled={crud.adding || !crud.newName.trim()}>
            Add topic
          </Button>
        </div>
      </div>
    </Card>
  )
}

function TopicEditRow({ crud, id, descLabel, descPlaceholder }: { crud: TopicCrud; id: string; descLabel: string; descPlaceholder?: string }) {
  return (
    <EditRow>
      <TextField label="Topic name" size="sm" value={crud.editName} onChange={e => crud.setEditName(e.target.value)} autoFocus />
      <Textarea label={descLabel} optional rows={3} value={crud.editDesc} onChange={e => crud.setEditDesc(e.target.value)} placeholder={descPlaceholder} />
      <div className="flex gap-2">
        <Button size="sm" iconStart="check" onClick={() => crud.save(id)}>Save</Button>
        <Button size="sm" variant="ghost" onClick={() => crud.setEditId(null)}>Cancel</Button>
      </div>
    </EditRow>
  )
}

function TopicDeleteDialog({ crud }: { crud: TopicCrud }) {
  const lower = crud.noun.toLowerCase()
  return (
    <ConfirmDeleteDialog
      target={crud.del.target}
      title={`Delete this ${lower}?`}
      confirmLabel={`Delete ${lower}`}
      onClose={() => crud.del.setTarget(null)}
      onConfirm={crud.del.confirm}
    />
  )
}

// ── Issue Topics list ────────────────────────────────────────────────────────
function IssueTopicList({ items: init }: { items: IssueTopic[] }) {
  const crud = useTopicCrud('issue', init)
  const descLabel = 'Definition'
  const descPlaceholder = 'What original issues were combined into this class?'

  return (
    <div className="flex flex-col gap-4">
      <TopicAddCard crud={crud} title="Add issue topic" descLabel={descLabel} descPlaceholder={descPlaceholder} />

      {crud.items.length === 0 ? (
        <EmptyCard title="No issue topics yet">Add one above.</EmptyCard>
      ) : (
        <List label="Issue topics">
          {crud.items.map(item => {
            if (crud.editId === item.id) {
              return <TopicEditRow key={item.id} crud={crud} id={item.id} descLabel={descLabel} descPlaceholder={descPlaceholder} />
            }
            const isExpanded = crud.expanded === item.id
            return (
              <ListItem
                key={item.id}
                title={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {item.name}
                    {item.description && <Badge variant="teal">has definition</Badge>}
                  </span>
                }
                description={item.description ? (
                  isExpanded ? (
                    <span
                      className="mt-1 block"
                      style={{ padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-sm)', background: 'var(--surface-200)' }}
                    >
                      <span className="eyebrow block uppercase" style={{ color: 'var(--ink-muted)', marginBottom: 'var(--space-1)' }}>
                        Included in this class
                      </span>
                      <span className="block" style={{ color: 'var(--ink)', whiteSpace: 'pre-wrap' }}>{item.description}</span>
                    </span>
                  ) : truncate(item.description, 100)
                ) : undefined}
                actions={
                  <>
                    {item.description && (
                      <IconButton
                        icon={isExpanded ? 'chevron-up' : 'chevron-down'}
                        label={isExpanded ? `Hide definition of ${item.name}` : `Show definition of ${item.name}`}
                        aria-expanded={isExpanded}
                        size="sm"
                        onClick={() => crud.setExpanded(isExpanded ? null : item.id)}
                      />
                    )}
                    <RowMenu
                      name={item.name}
                      onEdit={() => crud.startEdit(item)}
                      onDelete={() => crud.del.setTarget({ id: item.id, name: item.name })}
                    />
                  </>
                }
              />
            )
          })}
        </List>
      )}

      <TopicDeleteDialog crud={crud} />
    </div>
  )
}

// ── Solution Topics list ─────────────────────────────────────────────────────
function SolutionTopicList({ items: init, solutions: initSols }: { items: SolutionTopic[]; solutions: Solution[] }) {
  const crud = useTopicCrud('solution', init)
  const [solutions] = useState(initSols)

  return (
    <div className="flex flex-col gap-4">
      <TopicAddCard crud={crud} title="Add solution topic" descLabel="Description" descPlaceholder="Description…" />

      {crud.items.length === 0 ? (
        <EmptyCard title="No solution topics yet">Add one above.</EmptyCard>
      ) : (
        <List label="Solution topics">
          {crud.items.map(item => {
            if (crud.editId === item.id) {
              return <TopicEditRow key={item.id} crud={crud} id={item.id} descLabel="Description" />
            }
            const relatedSols = solutions.filter(s => s.category === item.name)
            const isExpanded = crud.expanded === item.id
            const hasDetail = !!item.description || isExpanded
            return (
              <ListItem
                key={item.id}
                title={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {item.name}
                    {relatedSols.length > 0 && <Badge variant="teal">{relatedSols.length}</Badge>}
                  </span>
                }
                description={hasDetail ? (
                  <span className="flex flex-col gap-2">
                    {item.description && <span>{item.description}</span>}
                    {isExpanded && relatedSols.length > 0 && (
                      <List density="compact" label={`Knowledge base solutions for ${item.name}`}>
                        {relatedSols.map(sol => (
                          <ListItem
                            key={sol.id}
                            title={sol.title}
                            description={sol.description ? truncate(sol.description, 120) : undefined}
                            meta={`Used in ${sol._count.tickets} tickets`}
                          />
                        ))}
                      </List>
                    )}
                    {isExpanded && relatedSols.length === 0 && (
                      <span className="caption">No KB solutions linked to this topic yet.</span>
                    )}
                  </span>
                ) : undefined}
                actions={
                  <>
                    <IconButton
                      icon={isExpanded ? 'chevron-up' : 'chevron-down'}
                      label={isExpanded ? `Hide solutions for ${item.name}` : `Show solutions for ${item.name}`}
                      aria-expanded={isExpanded}
                      size="sm"
                      onClick={() => crud.setExpanded(isExpanded ? null : item.id)}
                    />
                    <RowMenu
                      name={item.name}
                      onEdit={() => crud.startEdit(item)}
                      onDelete={() => crud.del.setTarget({ id: item.id, name: item.name })}
                    />
                  </>
                }
              />
            )
          })}
        </List>
      )}

      <TopicDeleteDialog crud={crud} />
    </div>
  )
}

// ── Documentation links list ──────────────────────────────────────────────────
const EMPTY_DOC_FORM = { title: '', url: '', section: DEFAULT_DOC_SECTION as string, description: '', order: '0' }
type DocForm = typeof EMPTY_DOC_FORM

function DocLinkFields({ form, set, autoFocus }: { form: DocForm; set: (f: keyof DocForm, v: string) => void; autoFocus?: boolean }) {
  return (
    <>
      <TextField label="Title" value={form.title} onChange={e => set('title', e.target.value)} placeholder="Title" autoFocus={autoFocus} />
      <TextField label="URL" type="url" value={form.url} onChange={e => set('url', e.target.value)} placeholder="https://…" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
        <Select
          label="Section"
          // A link still filed under a retired section keeps it as an option until it is moved.
          options={(DOC_SECTIONS as readonly string[]).includes(form.section) ? [...DOC_SECTIONS] : [...DOC_SECTIONS, form.section]}
          value={form.section}
          onChange={e => set('section', e.target.value)}
        />
        <NumberField
          label="Order"
          min={0}
          value={form.order === '' ? null : (Number.isNaN(parseInt(form.order)) ? null : parseInt(form.order))}
          onChange={v => set('order', v == null ? '' : String(v))}
        />
      </div>
      <Textarea label="Description" optional rows={3} value={form.description} onChange={e => set('description', e.target.value)} placeholder="Description…" />
    </>
  )
}

/** addAt value for the add form opened from the button above all sections. */
const ADD_TOP = '__top__'

function DocLinkList({ items: init }: { items: DocLink[] }) {
  const { toast } = useToast()
  const [items, setItems] = useState(init)
  /** Where the add form is open: null = closed, ADD_TOP = above the sections, else under that section. */
  const [addAt, setAddAt] = useState<string | null>(null)
  const [newForm, setNewForm] = useState(EMPTY_DOC_FORM)
  const [editId, setEditId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState(EMPTY_DOC_FORM)
  const [addError, setAddError] = useState<string | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const del = useDelete<DocLink>('/api/documentation', 'Documentation link', setItems)

  function setNew(f: keyof DocForm, v: string) { setNewForm(p => ({ ...p, [f]: v })) }
  function openAdd(at: string) {
    setNewForm({ ...EMPTY_DOC_FORM, section: at === ADD_TOP ? DEFAULT_DOC_SECTION : at })
    setAddError(null)
    setAddAt(at)
  }
  function setEd(f: keyof DocForm, v: string) { setEditForm(p => ({ ...p, [f]: v })) }

  async function addLink() {
    if (!newForm.title.trim() || !newForm.url.trim()) return
    setSaving(true); setAddError(null)
    try {
      const res = await fetch('/api/documentation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newForm.title.trim(), url: newForm.url.trim(),
          section: newForm.section.trim() || null,
          description: newForm.description.trim() || null,
          order: parseInt(newForm.order) || 0,
        }),
      })
      if (!res.ok) { const d = await res.json().catch(() => ({})); setAddError(d.error ?? 'Failed to add') }
      else {
        const item = await res.json()
        setItems(s => [...s, item]); setNewForm(EMPTY_DOC_FORM); setAddAt(null)
        toast({ tone: 'success', title: 'Documentation link added', message: item.title })
      }
    } catch { setAddError('Network error') }
    setSaving(false)
  }

  async function saveLink(id: string) {
    setSaving(true); setEditError(null)
    try {
      const res = await fetch(`/api/documentation/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editForm.title.trim(), url: editForm.url.trim(),
          section: editForm.section.trim() || null,
          description: editForm.description.trim() || null,
          order: parseInt(editForm.order) || 0,
        }),
      })
      if (!res.ok) { const d = await res.json().catch(() => ({})); setEditError(d.error ?? 'Failed to save') }
      else {
        const item = await res.json()
        setItems(s => s.map(x => x.id === id ? item : x)); setEditId(null)
        toast({ tone: 'success', title: 'Documentation link saved' })
      }
    } catch { setEditError('Network error') }
    setSaving(false)
  }

  const addCard = (
    <Card title="Add documentation link">
      <div className="flex flex-col gap-3">
        <DocLinkFields form={newForm} set={setNew} autoFocus />
        {addError && <Alert tone="danger">{addError}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => { setAddAt(null); setAddError(null) }}>Cancel</Button>
          <Button
            variant="primary"
            iconStart="plus"
            onClick={addLink}
            loading={saving}
            disabled={saving || !newForm.title.trim() || !newForm.url.trim()}
          >
            {saving ? 'Adding…' : 'Add link'}
          </Button>
        </div>
      </div>
    </Card>
  )

  const row = (item: DocLink) => editId === item.id ? (
    <EditRow key={item.id}>
      <DocLinkFields form={editForm} set={setEd} />
      {editError && <Alert tone="danger">{editError}</Alert>}
      <div className="flex gap-2">
        <Button size="sm" iconStart="check" onClick={() => saveLink(item.id)} loading={saving} disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => { setEditId(null); setEditError(null) }}>Cancel</Button>
      </div>
    </EditRow>
  ) : (
    <ListItem
      key={item.id}
      title={item.title}
      description={
        <span className="flex min-w-0 flex-col gap-1">
          <span className="block min-w-0 truncate">
            <Link href={item.url} external>{item.url}</Link>
          </span>
          {item.description && <span>{truncate(item.description, 120)}</span>}
        </span>
      }
      actions={
        <RowMenu
          name={item.title}
          onEdit={() => {
            setEditId(item.id)
            setEditForm({ title: item.title, url: item.url, section: docSection(item.section), description: item.description ?? '', order: String(item.order) })
            setEditError(null)
          }}
          onDelete={() => del.setTarget({ id: item.id, name: item.title })}
        />
      }
    />
  )

  return (
    <div className="flex flex-col gap-6">
      {/* Add form (opened from the top button; each section also has its own Add button) */}
      {addAt === ADD_TOP ? addCard : (
        <div>
          <Button variant="primary" iconStart="plus" onClick={() => openAdd(ADD_TOP)}>Add link</Button>
        </div>
      )}

      {/* One block per section, in the Documentation page's order; empty sections included. */}
      {groupDocsBySection(items).map(({ section, items: links }) => (
        <section key={section} className="flex flex-col gap-2" aria-label={section}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="heading-sm" style={{ color: 'var(--ink)', margin: 0 }}>{section}</h2>
              <Badge>{`${links.length} link${links.length !== 1 ? 's' : ''}`}</Badge>
            </div>
            {addAt !== section && (
              <Button size="sm" variant="ghost" iconStart="plus" onClick={() => openAdd(section)} aria-label={`Add link to ${section}`}>
                Add
              </Button>
            )}
          </div>
          {addAt === section && addCard}
          {links.length > 0 ? (
            <List label={`${section} links`}>{links.map(row)}</List>
          ) : addAt !== section && (
            <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>No links in this section yet.</p>
          )}
        </section>
      ))}

      <ConfirmDeleteDialog
        target={del.target}
        title="Delete this documentation link?"
        confirmLabel="Delete link"
        onClose={() => del.setTarget(null)}
        onConfirm={del.confirm}
      />
    </div>
  )
}

// ── Main Library Client ─────────────────────────────────────────────────────
export default function LibraryClient({ issueTopics, popZones, partners, solutionTopics, solutions, docLinks, professionalRequests, initialTab }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab ?? 'issues')

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: 'issues', label: 'Issues', count: issueTopics.length },
    { id: 'popzones', label: 'Pop Zones', count: popZones.length },
    { id: 'partners', label: 'Partners', count: partners.length },
    { id: 'solutions', label: 'Solutions', count: solutionTopics.length },
    { id: 'documentation', label: 'Documentation', count: docLinks.length },
    { id: 'professional-requests', label: 'Professional request', count: professionalRequests.reduce((n, s) => n + s.links.length, 0) },
  ]

  return (
    <div className="flex flex-col gap-4">
      <Tabs id={TABS_ID} label="Library sections" items={tabs} value={tab} onChange={id => setTab(id as Tab)} />

      <div {...tabPanelProps(TABS_ID, tab)}>
        {tab === 'issues' && (
          <IssueTopicList items={issueTopics} />
        )}
        {tab === 'popzones' && (
          <SimpleList items={popZones} apiBase="/api/settings/popzones" noun="Pop zone" />
        )}
        {tab === 'partners' && (
          <SimpleList items={partners} apiBase="/api/settings/partners" noun="Partner" />
        )}
        {tab === 'solutions' && (
          <SolutionTopicList items={solutionTopics} solutions={solutions} />
        )}
        {tab === 'documentation' && (
          <DocLinkList items={docLinks} />
        )}
        {tab === 'professional-requests' && (
          <ProfessionalRequestsTab sections={professionalRequests} canManage />
        )}
      </div>
    </div>
  )
}
