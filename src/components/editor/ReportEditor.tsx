'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { Alert, Button, Icon, IconButton, Spinner, TextField, ToggleButtonGroup, safeUrl, type IconName } from '@mdesign-solutions/ui'
import {
  FIGURE_ALIGNS,
  FIGURE_SIZES,
  IMAGE_HOST_PREFIX,
  isReportHtmlEmpty,
  sanitizeReportHtml,
  type FigureAlign,
  type FigureSize,
} from '@/lib/report-html'

/**
 * Rich-text editor for the report write-up. It follows the M.Design RichTextEditor (same frame, toolbar,
 * link bar, content styles and behaviour) and adds images: figures are top-level blocks with an image bar
 * (align, size, alt text, caption, move, delete), drag to move, paste/drop upload, and its own undo history.
 * The DS package is not modified; this component only reuses its class names and components.
 */

type Tool =
  | 'bold' | 'italic' | 'underline' | 'strikethrough' | 'heading' | 'bulletList' | 'numberedList'
  | 'quote' | 'link' | 'code' | 'image' | 'undo' | 'redo'

const TOOL_ORDER: (Tool | '|')[] = [
  'bold', 'italic', 'underline', 'strikethrough', '|', 'heading', 'bulletList', 'numberedList', 'quote', '|',
  'link', 'code', 'image', '|', 'undo', 'redo',
]
const TOOL_LABEL: Record<Tool, string> = {
  bold: 'Bold', italic: 'Italic', underline: 'Underline', strikethrough: 'Strikethrough', heading: 'Heading',
  bulletList: 'Bulleted list', numberedList: 'Numbered list', quote: 'Quote', link: 'Link', code: 'Code',
  image: 'Insert image', undo: 'Undo', redo: 'Redo',
}
const TOOL_ICON: Record<Tool, IconName> = {
  bold: 'bold', italic: 'italic', underline: 'underline', strikethrough: 'strikethrough', heading: 'heading',
  bulletList: 'list', numberedList: 'list-ordered', quote: 'quote', link: 'link', code: 'code', image: 'image',
  undo: 'undo-2', redo: 'redo-2',
}
const TOOL_KEYS: Partial<Record<Tool, string>> = {
  bold: 'Control+B', italic: 'Control+I', underline: 'Control+U', link: 'Control+K', undo: 'Control+Z', redo: 'Control+Y',
}
const NOT_TOGGLES: Tool[] = ['undo', 'redo', 'image']
/** Tools that work on text: switched off while an image is selected. */
const TEXT_TOOLS: Tool[] = ['bold', 'italic', 'underline', 'strikethrough', 'heading', 'bulletList', 'numberedList', 'quote', 'link', 'code']

const ALIGN_ITEMS = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
]
const SIZE_ITEMS = [
  { value: 's', label: 'Small' },
  { value: 'm', label: 'Medium' },
  { value: 'l', label: 'Large' },
  { value: 'full', label: 'Full' },
]

const HISTORY_CAP = 100
const TYPING_DEBOUNCE_MS = 500
const BLOCK_TAGS = new Set(['P', 'H3', 'UL', 'OL', 'BLOCKQUOTE', 'FIGURE'])
const RENAME_BLOCKS: Record<string, string> = { H1: 'H3', H2: 'H3', H4: 'H3', H5: 'H3', H6: 'H3', DIV: 'P', PRE: 'P' }
const FIGURE_SELECTOR = 'figure.tf-figure'

export interface ReportImageResult {
  url: string
  width: number
  height: number
}

export interface ReportEditorProps {
  label?: React.ReactNode
  /** Id of an element elsewhere on the page that names the editor, when there is no `label`. */
  labelledBy?: string
  /** Accessible name when there is neither `label` nor `labelledBy`. */
  ariaLabel?: string
  hint?: React.ReactNode
  error?: React.ReactNode
  optional?: boolean | string
  id?: string
  className?: string
  /** Controlled HTML. */
  value?: string
  /** Starting HTML when uncontrolled. */
  defaultValue?: string
  /** Called with the normalised HTML after every change; '' when empty. */
  onChange?: (html: string) => void
  /** Uploads an image and resolves with its address and size. Without it, the image tool is hidden. */
  onImageUpload?: (file: File, onProgress?: (percent: number) => void) => Promise<ReportImageResult>
  placeholder?: string
  minHeight?: number | string
  readOnly?: boolean
  disabled?: boolean
}

interface Caret { block: number; offset: number }
interface Snapshot { html: string; caret: Caret | null }
interface FigureInfo { align: FigureAlign; size: FigureSize; alt: string; caption: string; canUp: boolean; canDown: boolean }
interface Upload { id: string; el: HTMLElement; name: string; progress: number }
interface LinkState { url: string; existing: boolean }

/* ------------------------------------------------------------------ DOM helpers */

function exec(cmd: string, value?: string): boolean {
  if (typeof document === 'undefined' || typeof document.execCommand !== 'function') return false
  try {
    return document.execCommand(cmd, false, value)
  } catch {
    return false
  }
}

function queryState(cmd: string): boolean {
  try {
    return typeof document.queryCommandState === 'function' && document.queryCommandState(cmd)
  } catch {
    return false
  }
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function linkTarget(raw: string): string | null {
  const url = safeUrl(raw)
  return url && /^(https?:|mailto:)/i.test(url) ? url : null
}

function isBlankBlock(el: Element): boolean {
  return el.tagName === 'P' && !(el.textContent || '').trim() && !el.querySelector('img')
}

function isUploading(el: Element | null): boolean {
  return !!el && el.hasAttribute('data-upload-id')
}

function figureOf(node: EventTarget | null): HTMLElement | null {
  return node instanceof Element ? (node.closest(FIGURE_SELECTOR) as HTMLElement | null) : null
}

/** The HTML the editor reports: no selection/drag/upload artefacts, no trailing empty paragraphs, sanitised; '' when empty. */
function serialize(root: HTMLElement): string {
  const clone = root.cloneNode(true) as HTMLElement
  clone.querySelectorAll('[data-upload-id]').forEach((n) => n.remove())
  while (clone.lastElementChild && isBlankBlock(clone.lastElementChild)) clone.lastElementChild.remove()
  const html = sanitizeReportHtml(clone.innerHTML)
  return isReportHtmlEmpty(html) ? '' : html
}

function hasContent(root: HTMLElement): boolean {
  return !!root.querySelector('img,li,[data-upload-id]') || !!(root.textContent || '').trim()
}

function altFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()
}

function decorateFigure(fig: HTMLElement, editable: boolean) {
  const img = fig.querySelector('img')
  if (isUploading(fig)) {
    fig.setAttribute('contenteditable', 'false')
    return
  }
  if (editable) {
    fig.setAttribute('contenteditable', 'false')
    fig.setAttribute('draggable', 'true')
    fig.tabIndex = 0
    fig.setAttribute('aria-label', `Image: ${img?.getAttribute('alt')?.trim() || 'no alt text'}`)
    if (img) img.draggable = false
  } else {
    fig.removeAttribute('contenteditable')
    fig.removeAttribute('draggable')
    fig.removeAttribute('tabindex')
    fig.removeAttribute('aria-label')
  }
}

function makeFigure(img: ReportImageResult, alt: string): HTMLElement {
  const fig = document.createElement('figure')
  fig.className = 'tf-figure'
  fig.dataset.align = 'center'
  fig.dataset.size = 'm'
  const el = document.createElement('img')
  el.setAttribute('src', img.url)
  el.setAttribute('alt', alt)
  if (img.width > 0) el.setAttribute('width', String(Math.round(img.width)))
  if (img.height > 0) el.setAttribute('height', String(Math.round(img.height)))
  fig.appendChild(el)
  return fig
}

function topLevelChild(root: HTMLElement, node: Node | null): HTMLElement | null {
  let n: Node | null = node
  while (n && n.parentNode !== root) n = n.parentNode
  return n instanceof HTMLElement ? n : null
}

function getCaret(root: HTMLElement): Caret | null {
  const sel = window.getSelection()
  if (!sel || !sel.rangeCount) return null
  const r = sel.getRangeAt(0)
  if (!root.contains(r.startContainer)) return null
  const block = topLevelChild(root, r.startContainer)
  if (!block || block.tagName === 'FIGURE') return null
  const pre = document.createRange()
  pre.selectNodeContents(block)
  pre.setEnd(r.startContainer, r.startOffset)
  return { block: Array.prototype.indexOf.call(root.childNodes, block), offset: pre.toString().length }
}

function placeCaretAtEnd(block: Node) {
  const sel = window.getSelection()
  if (!sel) return
  const r = document.createRange()
  r.selectNodeContents(block)
  r.collapse(false)
  sel.removeAllRanges()
  sel.addRange(r)
}

function placeCaretAtStart(block: Node) {
  const sel = window.getSelection()
  if (!sel) return
  const r = document.createRange()
  r.selectNodeContents(block)
  r.collapse(true)
  sel.removeAllRanges()
  sel.addRange(r)
}

function setCaret(root: HTMLElement, caret: Caret) {
  const block = root.childNodes[Math.min(caret.block, root.childNodes.length - 1)]
  if (!block || (block instanceof HTMLElement && block.tagName === 'FIGURE')) return
  const sel = window.getSelection()
  if (!sel) return
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  let remaining = caret.offset
  let node: Node | null
  while ((node = walker.nextNode())) {
    const len = (node.textContent || '').length
    if (remaining <= len) {
      const r = document.createRange()
      r.setStart(node, remaining)
      r.collapse(true)
      sel.removeAllRanges()
      sel.addRange(r)
      return
    }
    remaining -= len
  }
  placeCaretAtEnd(block)
}

/** Whether the collapsed caret sits at the very start / end of a block's text. */
function caretAtBoundary(block: Element, edge: 'start' | 'end'): boolean {
  const sel = window.getSelection()
  if (!sel || !sel.rangeCount || !sel.isCollapsed || !sel.focusNode || !block.contains(sel.focusNode)) return false
  const r = document.createRange()
  r.selectNodeContents(block)
  if (edge === 'end') r.setStart(sel.focusNode, sel.focusOffset)
  else r.setEnd(sel.focusNode, sel.focusOffset)
  return r.toString() === ''
}

/** Whether the caret is on the first / last visual line of a block (so Arrow Up/Down would leave it). */
function caretOnEdgeLine(block: Element, edge: 'first' | 'last'): boolean {
  const sel = window.getSelection()
  if (!sel || !sel.rangeCount || !sel.isCollapsed) return false
  const caret = sel.getRangeAt(0).getClientRects()[0]
  if (!caret || caret.height === 0) return caretAtBoundary(block, edge === 'first' ? 'start' : 'end')
  const box = block.getBoundingClientRect()
  return edge === 'first' ? caret.top - box.top < caret.height : box.bottom - caret.bottom < caret.height
}

function newParagraph(): HTMLParagraphElement {
  const p = document.createElement('p')
  p.appendChild(document.createElement('br'))
  return p
}

/** Brings the content back to the report model after the browser or a paste has touched it. */
function fixStructure(root: HTMLElement, editable: boolean) {
  const sel = window.getSelection()
  const keep = sel && sel.rangeCount && root.contains(sel.anchorNode)
    ? { a: sel.anchorNode, ao: sel.anchorOffset, f: sel.focusNode, fo: sel.focusOffset }
    : null

  // Rename foreign blocks, wrap loose text/inline nodes in paragraphs, drop whitespace between blocks.
  let run: HTMLParagraphElement | null = null
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE && !(child.textContent || '').trim()) {
      child.parentNode?.removeChild(child)
      run = null
      continue
    }
    if (child instanceof HTMLElement && RENAME_BLOCKS[child.tagName]) {
      const renamed = document.createElement(RENAME_BLOCKS[child.tagName])
      while (child.firstChild) renamed.appendChild(child.firstChild)
      root.replaceChild(renamed, child)
      run = null
      continue
    }
    if (child instanceof HTMLElement && BLOCK_TAGS.has(child.tagName)) {
      run = null
      continue
    }
    if (child.nodeType === Node.TEXT_NODE || child instanceof HTMLElement) {
      if (!run) {
        run = document.createElement('p')
        root.insertBefore(run, child)
      }
      run.appendChild(child)
    }
  }

  // A figure is never inside another block: lift it out, after its top-level ancestor.
  root.querySelectorAll(FIGURE_SELECTOR).forEach((fig) => {
    if (fig.parentNode === root) return
    const top = topLevelChild(root, fig)
    if (top) top.after(fig)
  })

  if (!root.firstChild) root.appendChild(newParagraph())
  const last = root.lastElementChild
  if (last && last.tagName === 'FIGURE') root.appendChild(newParagraph())
  root.querySelectorAll<HTMLElement>(FIGURE_SELECTOR).forEach((fig) => decorateFigure(fig, editable))

  if (keep && keep.a && keep.f && root.contains(keep.a) && root.contains(keep.f)) {
    try {
      window.getSelection()?.setBaseAndExtent(keep.a, keep.ao, keep.f, keep.fo)
    } catch {
      /* the nodes changed shape; leave the browser's selection */
    }
  }
}

/** A caret range at a screen point, for dropping text. */
function rangeFromPoint(x: number, y: number): Range | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
  }
  if (doc.caretRangeFromPoint) return doc.caretRangeFromPoint(x, y)
  const pos = doc.caretPositionFromPoint?.(x, y)
  if (!pos) return null
  const r = document.createRange()
  r.setStart(pos.offsetNode, pos.offset)
  r.collapse(true)
  return r
}

function insertHtmlAtSelection(html: string) {
  if (exec('insertHTML', html)) return
  const sel = window.getSelection()
  if (!sel || !sel.rangeCount) return
  const r = sel.getRangeAt(0)
  r.deleteContents()
  const tpl = document.createElement('template')
  tpl.innerHTML = html
  const frag = tpl.content
  const lastNode = frag.lastChild
  r.insertNode(frag)
  if (lastNode) {
    r.setStartAfter(lastNode)
    r.collapse(true)
    sel.removeAllRanges()
    sel.addRange(r)
  }
}

function plainTextToHtml(text: string): string {
  const parts = text.replace(/\r\n?/g, '\n').split(/\n+/).map((s) => s.trim()).filter(Boolean)
  return parts.map((p) => `<p>${escapeHtml(p)}</p>`).join('')
}

/* ------------------------------------------------------------------ component */

export default function ReportEditor({
  label,
  labelledBy,
  ariaLabel,
  hint,
  error,
  optional,
  id,
  className,
  value,
  defaultValue,
  onChange,
  onImageUpload,
  placeholder,
  minHeight = 240,
  readOnly = false,
  disabled = false,
}: ReportEditorProps) {
  const autoId = useId()
  const fieldId = id ?? `report-editor-${autoId.replace(/:/g, '')}`
  const editable = !readOnly && !disabled

  const rootRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const linkInputRef = useRef<HTMLInputElement>(null)
  const toolRefs = useRef<(HTMLButtonElement | null)[]>([])
  const savedRange = useRef<Range | null>(null)
  const lastEmitted = useRef<string | null>(null)
  const history = useRef<{ stack: Snapshot[]; idx: number }>({ stack: [], idx: -1 })
  const typingTimer = useRef<number | null>(null)
  const pendingSnap = useRef(false)
  const dragFig = useRef<HTMLElement | null>(null)
  const dropBefore = useRef<Element | null>(null)
  const textDrag = useRef<Range | null>(null)
  const pickPosition = useRef<{ before: Node | null; replace: Element | null } | null>(null)
  const uploadSeq = useRef(0)
  const onChangeRef = useRef(onChange)
  const onUploadRef = useRef(onImageUpload)
  useEffect(() => {
    onChangeRef.current = onChange
    onUploadRef.current = onImageUpload
  })

  const [fmt, setFmt] = useState<Record<string, boolean>>({})
  const [empty, setEmpty] = useState(true)
  const [rovingIdx, setRovingIdx] = useState(0)
  const [link, setLink] = useState<LinkState | null>(null)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [selected, setSelected] = useState<HTMLElement | null>(null)
  const selectedRef = useRef<HTMLElement | null>(null) // the same figure, for handlers that change its DOM
  const [info, setInfo] = useState<FigureInfo | null>(null)
  const [dropY, setDropY] = useState<number | null>(null)

  const hasUpload = !!onImageUpload
  const tools = TOOL_ORDER.filter((t) => t === '|' || t !== 'image' || hasUpload).filter((t, i, arr) => {
    if (t !== '|') return true
    return i > 0 && i < arr.length - 1 && arr[i - 1] !== '|'
  })
  const toolList = tools.filter((t): t is Tool => t !== '|')

  /* ---------------------------------------------------------------- history & change */

  const pushSnapshot = useCallback((html: string) => {
    const c = contentRef.current
    const h = history.current
    const caret = c ? getCaret(c) : null
    if (h.stack[h.idx] && h.stack[h.idx].html === html) {
      h.stack[h.idx].caret = caret
      return
    }
    h.stack = h.stack.slice(0, h.idx + 1)
    h.stack.push({ html, caret })
    if (h.stack.length > HISTORY_CAP) h.stack.shift()
    h.idx = h.stack.length - 1
  }, [])

  const flushSnapshot = useCallback(() => {
    if (typingTimer.current !== null) {
      window.clearTimeout(typingTimer.current)
      typingTimer.current = null
    }
    if (pendingSnap.current) {
      pendingSnap.current = false
      const c = contentRef.current
      if (c) pushSnapshot(serialize(c))
    }
  }, [pushSnapshot])

  /** Call before a structural change so the text typed so far stays its own undo step. */
  const beforeStruct = flushSnapshot

  const commit = useCallback(
    (mode: 'typing' | 'struct') => {
      const c = contentRef.current
      if (!c) return
      fixStructure(c, editable)
      setEmpty(!hasContent(c))
      const html = serialize(c)
      if (html !== lastEmitted.current) {
        lastEmitted.current = html
        onChangeRef.current?.(html)
      }
      if (mode === 'struct') {
        if (typingTimer.current !== null) window.clearTimeout(typingTimer.current)
        typingTimer.current = null
        pendingSnap.current = false
        pushSnapshot(html)
      } else {
        pendingSnap.current = true
        if (typingTimer.current !== null) window.clearTimeout(typingTimer.current)
        typingTimer.current = window.setTimeout(flushSnapshot, TYPING_DEBOUNCE_MS)
      }
    },
    [editable, flushSnapshot, pushSnapshot],
  )

  useEffect(
    () => () => {
      if (typingTimer.current !== null) window.clearTimeout(typingTimer.current)
    },
    [],
  )

  /* ---------------------------------------------------------------- image selection */

  const readFigure = (fig: HTMLElement): FigureInfo => {
    const align = fig.dataset.align as FigureAlign
    const size = fig.dataset.size as FigureSize
    return {
      align: (FIGURE_ALIGNS as readonly string[]).includes(align) ? align : 'center',
      size: (FIGURE_SIZES as readonly string[]).includes(size) ? size : 'm',
      alt: fig.querySelector('img')?.getAttribute('alt') ?? '',
      caption: fig.querySelector('figcaption')?.textContent ?? '',
      canUp: !!fig.previousElementSibling,
      canDown: !!fig.nextElementSibling,
    }
  }

  const clearSelection = useCallback(() => {
    contentRef.current?.querySelectorAll('.is-selected').forEach((n) => n.classList.remove('is-selected'))
    selectedRef.current = null
    setSelected(null)
    setInfo(null)
  }, [])

  const selectFigure = useCallback(
    (fig: HTMLElement) => {
      if (!editable || isUploading(fig)) return
      contentRef.current?.querySelectorAll('.is-selected').forEach((n) => n !== fig && n.classList.remove('is-selected'))
      fig.classList.add('is-selected')
      selectedRef.current = fig
      setSelected(fig)
      setInfo(readFigure(fig))
      if (document.activeElement !== fig) fig.focus({ preventScroll: true })
    },
    [editable],
  )

  /** Leaves image selection and puts the caret in the nearest paragraph. */
  const leaveFigure = useCallback(
    (fig: HTMLElement, prefer: 'next' | 'prev' = 'next') => {
      const c = contentRef.current
      const order = prefer === 'next' ? [fig.nextElementSibling, fig.previousElementSibling] : [fig.previousElementSibling, fig.nextElementSibling]
      const target = order.find((n) => n && n.tagName !== 'FIGURE') ?? null
      clearSelection()
      if (target) {
        c?.focus({ preventScroll: true })
        if (prefer === 'next') placeCaretAtStart(target)
        else placeCaretAtEnd(target)
      } else {
        c?.focus({ preventScroll: true })
      }
    },
    [clearSelection],
  )

  const patchFigure = (patch: Partial<Pick<FigureInfo, 'align' | 'size' | 'alt' | 'caption'>>) => {
    const fig = selectedRef.current
    if (!fig || !fig.isConnected) return
    const typing = patch.alt !== undefined || patch.caption !== undefined
    if (!typing) beforeStruct()
    if (patch.align) fig.dataset.align = patch.align
    if (patch.size) fig.dataset.size = patch.size
    if (patch.alt !== undefined) {
      fig.querySelector('img')?.setAttribute('alt', patch.alt)
      fig.setAttribute('aria-label', `Image: ${patch.alt.trim() || 'no alt text'}`)
    }
    if (patch.caption !== undefined) {
      let cap = fig.querySelector('figcaption')
      if (patch.caption.trim()) {
        if (!cap) {
          cap = document.createElement('figcaption')
          fig.appendChild(cap)
        }
        cap.textContent = patch.caption
      } else {
        cap?.remove()
      }
    }
    setInfo((cur) => (cur ? { ...cur, ...patch } : readFigure(fig)))
    commit(typing ? 'typing' : 'struct')
  }

  const moveFigure = (dir: -1 | 1) => {
    const fig = selectedRef.current
    if (!fig || !fig.isConnected) return
    beforeStruct()
    const prev = fig.previousElementSibling
    const next = fig.nextElementSibling
    if (dir < 0 && prev) prev.before(fig)
    else if (dir > 0 && next) next.after(fig)
    commit('struct')
    setInfo(readFigure(fig))
    fig.scrollIntoView({ block: 'nearest' })
  }

  const deleteFigure = () => {
    const fig = selectedRef.current
    if (!fig || !fig.isConnected) return
    beforeStruct()
    const prefer = fig.nextElementSibling ? 'next' : 'prev'
    clearSelection()
    const neighbour = (prefer === 'next' ? fig.nextElementSibling : fig.previousElementSibling) as HTMLElement | null
    fig.remove()
    commit('struct')
    contentRef.current?.focus({ preventScroll: true })
    if (neighbour && neighbour.isConnected && neighbour.tagName !== 'FIGURE') {
      if (prefer === 'next') placeCaretAtStart(neighbour)
      else placeCaretAtEnd(neighbour)
    }
  }

  /* ---------------------------------------------------------------- undo / redo */

  const restore = useCallback(
    (snap: Snapshot) => {
      const c = contentRef.current
      if (!c) return
      clearSelection()
      c.innerHTML = snap.html
      fixStructure(c, editable)
      setEmpty(!hasContent(c))
      const html = serialize(c)
      if (html !== lastEmitted.current) {
        lastEmitted.current = html
        onChangeRef.current?.(html)
      }
      c.focus({ preventScroll: true })
      if (snap.caret) setCaret(c, snap.caret)
      else if (c.lastElementChild) placeCaretAtEnd(c.lastElementChild)
    },
    [clearSelection, editable],
  )

  const undo = useCallback(() => {
    flushSnapshot()
    const h = history.current
    if (h.idx <= 0) return
    h.idx -= 1
    restore(h.stack[h.idx])
  }, [flushSnapshot, restore])

  const redo = useCallback(() => {
    flushSnapshot()
    const h = history.current
    if (h.idx >= h.stack.length - 1) return
    h.idx += 1
    restore(h.stack[h.idx])
  }, [flushSnapshot, restore])

  /* ---------------------------------------------------------------- value sync */

  useEffect(() => {
    const c = contentRef.current
    if (!c) return
    const next = value !== undefined ? value : lastEmitted.current === null ? (defaultValue ?? '') : null
    if (next === null || next === lastEmitted.current) return
    clearSelection()
    c.innerHTML = sanitizeReportHtml(next)
    fixStructure(c, editable)
    const html = serialize(c)
    lastEmitted.current = html
    setEmpty(!hasContent(c))
    if (history.current.idx < 0) history.current = { stack: [{ html, caret: null }], idx: 0 }
    else pushSnapshot(html)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  useEffect(() => {
    const c = contentRef.current
    if (c) c.querySelectorAll<HTMLElement>(FIGURE_SELECTOR).forEach((fig) => decorateFigure(fig, editable))
    if (!editable) c?.querySelectorAll('.is-selected').forEach((n) => n.classList.remove('is-selected'))
  }, [editable])

  /* ---------------------------------------------------------------- toolbar state */

  const currentElement = useCallback((): HTMLElement | null => {
    const sel = window.getSelection()
    if (!sel || !sel.rangeCount) return null
    let n = sel.anchorNode
    if (n && n.nodeType === Node.TEXT_NODE) n = n.parentNode
    return n instanceof HTMLElement && contentRef.current?.contains(n) ? n : null
  }, [])

  const inside = useCallback((selector: string) => !!currentElement()?.closest(selector), [currentElement])

  const refreshFormats = useCallback(() => {
    setFmt({
      bold: queryState('bold') || inside('b,strong'),
      italic: queryState('italic') || inside('i,em'),
      underline: queryState('underline') || inside('u'),
      strikethrough: queryState('strikeThrough') || inside('s,strike'),
      heading: inside('h1,h2,h3,h4'),
      bulletList: inside('ul'),
      numberedList: inside('ol'),
      quote: inside('blockquote'),
      link: inside('a'),
      code: inside('code'),
    })
  }, [inside])

  useEffect(() => {
    const onSel = () => {
      const sel = window.getSelection()
      if (sel && sel.rangeCount && contentRef.current?.contains(sel.anchorNode)) {
        savedRange.current = sel.getRangeAt(0).cloneRange()
        refreshFormats()
      }
    }
    document.addEventListener('selectionchange', onSel)
    return () => document.removeEventListener('selectionchange', onSel)
  }, [refreshFormats])

  useEffect(() => {
    if (link) linkInputRef.current?.focus()
  }, [link])

  const restoreFocus = () => {
    contentRef.current?.focus()
    const sel = window.getSelection()
    if (sel && savedRange.current) {
      sel.removeAllRanges()
      sel.addRange(savedRange.current)
    }
  }

  /* ---------------------------------------------------------------- tools */

  const toggleCode = () => {
    const c = contentRef.current
    const code = currentElement()?.closest('code')
    if (c && code && c.contains(code)) {
      code.replaceWith(document.createTextNode(code.textContent || ''))
      return
    }
    const sel = window.getSelection()
    if (!sel || !sel.rangeCount || sel.isCollapsed) return
    const text = sel.toString()
    if (!exec('insertHTML', `<code>${escapeHtml(text)}</code>`)) {
      const r = sel.getRangeAt(0)
      const el = document.createElement('code')
      el.textContent = text
      r.deleteContents()
      r.insertNode(el)
    }
  }

  const openLink = () => {
    const a = currentElement()?.closest('a')
    setLink({ url: a?.getAttribute('href') || '', existing: !!a })
  }
  const cancelLink = () => {
    setLink(null)
    restoreFocus()
  }
  const applyLink = () => {
    const url = link ? linkTarget(link.url) : null
    setLink(null)
    restoreFocus()
    if (!url) return
    beforeStruct()
    const a = currentElement()?.closest('a')
    const sel = window.getSelection()
    if (a) a.setAttribute('href', url)
    else if (sel && !sel.isCollapsed) exec('createLink', url)
    else exec('insertHTML', `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`)
    commit('struct')
    refreshFormats()
  }
  const removeLink = () => {
    setLink(null)
    restoreFocus()
    beforeStruct()
    const a = currentElement()?.closest('a')
    if (a) {
      const r = document.createRange()
      r.selectNodeContents(a)
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(r)
    }
    exec('unlink')
    commit('struct')
    refreshFormats()
  }

  /** Where a new block goes: after the image or the block holding the caret. A blank paragraph there is replaced. */
  const positionFromCaret = (): { before: Node | null; replace: Element | null } => {
    const c = contentRef.current
    if (!c) return { before: null, replace: null }
    let block: HTMLElement | null = selected && selected.isConnected ? selected : null
    if (!block) {
      const sel = window.getSelection()
      const anchor = sel && sel.rangeCount && c.contains(sel.anchorNode) ? sel.anchorNode : savedRange.current?.startContainer
      block = anchor && c.contains(anchor) ? topLevelChild(c, anchor) : null
    }
    block ??= c.lastElementChild as HTMLElement | null
    if (!block) return { before: null, replace: null }
    return { before: block.nextSibling, replace: isBlankBlock(block) ? block : null }
  }

  const startUpload = async (file: File, before: Node | null) => {
    const c = contentRef.current
    const upload = onUploadRef.current
    if (!c || !upload) return
    const id = `u${(uploadSeq.current += 1)}`
    const el = document.createElement('figure')
    el.className = 'tf-figure tf-figure--uploading'
    el.dataset.align = 'center'
    el.dataset.size = 'm'
    el.setAttribute('data-upload-id', id)
    el.setAttribute('contenteditable', 'false')
    c.insertBefore(el, before && before.parentNode === c ? before : null)
    fixStructure(c, editable)
    setEmpty(false)
    setUploads((u) => [...u, { id, el, name: file.name, progress: 0 }])
    try {
      const result = await upload(file, (p) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, progress: p } : x))))
      if (!result.url.startsWith(IMAGE_HOST_PREFIX)) throw new Error('The image server returned an unexpected address.')
      if (!el.isConnected) return // removed meanwhile (for example by undo): drop the result
      beforeStruct()
      const fig = makeFigure(result, altFromFileName(file.name))
      decorateFigure(fig, editable)
      el.replaceWith(fig)
      commit('struct')
      selectFigure(fig)
    } catch (err) {
      el.remove()
      if (c.isConnected) {
        fixStructure(c, editable)
        setEmpty(!hasContent(c))
      }
      setUploadError(err instanceof Error && err.message ? err.message : 'The image could not be added.')
    } finally {
      setUploads((u) => u.filter((x) => x.id !== id))
    }
  }

  const insertFiles = (files: File[], pos: { before: Node | null; replace: Element | null }) => {
    if (!onUploadRef.current || files.length === 0) return
    setUploadError(null)
    beforeStruct()
    if (pos.replace && pos.replace.parentNode === contentRef.current) pos.replace.remove()
    for (const file of files) void startUpload(file, pos.before)
  }

  /** Pasted or dropped content: sanitised, never foreign markup. */
  const insertContent = (html: string, text: string) => {
    const clean = html ? sanitizeReportHtml(html) : ''
    const useHtml = !!clean && (!isReportHtmlEmpty(clean) || /<img\b/i.test(clean))
    beforeStruct()
    if (useHtml) insertHtmlAtSelection(clean)
    else if (text) {
      if (/\n/.test(text.trim())) insertHtmlAtSelection(plainTextToHtml(text))
      else if (!exec('insertText', text)) insertHtmlAtSelection(escapeHtml(text))
    } else return
    commit('struct')
  }

  const onToolClick = (tool: Tool) => {
    if (!editable || !contentRef.current) return
    if (tool === 'link') return openLink()
    if (tool === 'undo') return undo()
    if (tool === 'redo') return redo()
    if (tool === 'image') {
      setUploadError(null)
      pickPosition.current = positionFromCaret()
      fileRef.current?.click()
      return
    }
    if (selected) return
    beforeStruct()
    restoreFocus()
    switch (tool) {
      case 'bold':
      case 'italic':
      case 'underline':
        exec(tool)
        break
      case 'strikethrough':
        exec('strikeThrough')
        break
      case 'heading':
        exec('formatBlock', inside('h1,h2,h3,h4') ? '<p>' : '<h3>')
        break
      case 'quote':
        exec('formatBlock', inside('blockquote') ? '<p>' : '<blockquote>')
        break
      case 'bulletList':
        exec('insertUnorderedList')
        break
      case 'numberedList':
        exec('insertOrderedList')
        break
      case 'code':
        toggleCode()
        break
    }
    commit('struct')
    refreshFormats()
  }

  const toolDisabled = (t: Tool) => disabled || (!!selected && TEXT_TOOLS.includes(t))
  const enabledIdx = toolList.map((t, i) => (toolDisabled(t) ? -1 : i)).filter((i) => i >= 0)
  const stopIdx = enabledIdx.includes(rovingIdx) ? rovingIdx : (enabledIdx[0] ?? 0)

  const onToolbarKeyDown = (e: ReactKeyboardEvent) => {
    if (!enabledIdx.length) return
    const pos = Math.max(0, enabledIdx.indexOf(stopIdx))
    const n = enabledIdx.length
    const map: Record<string, number> = {
      ArrowRight: enabledIdx[(pos + 1) % n],
      ArrowLeft: enabledIdx[(pos - 1 + n) % n],
      Home: enabledIdx[0],
      End: enabledIdx[n - 1],
    }
    if (e.key in map) {
      e.preventDefault()
      setRovingIdx(map[e.key])
      toolRefs.current[map[e.key]]?.focus()
    }
  }

  /* ---------------------------------------------------------------- content events */

  const onInput = () => {
    const c = contentRef.current
    if (!c) return
    if (!c.firstChild) {
      const p = newParagraph()
      c.appendChild(p)
      placeCaretAtStart(p)
    }
    commit('typing')
  }

  const onPaste = (e: ReactClipboardEvent) => {
    if (!editable) return
    e.preventDefault()
    const html = e.clipboardData.getData('text/html')
    const text = e.clipboardData.getData('text/plain')
    const images = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith('image/'))
    if (images.length && !text.trim()) {
      insertFiles(images, positionFromCaret())
      return
    }
    if (selected) return
    insertContent(html, text)
  }

  const onContentKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!editable) return
    const c = contentRef.current
    if (!c) return
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    if (mod && key === 'z') {
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
      return
    }
    if (mod && key === 'y') {
      e.preventDefault()
      redo()
      return
    }
    if (mod && key === 'k') {
      e.preventDefault()
      if (!selected) openLink()
      return
    }

    const fig = selected
    if (fig && e.target === fig) {
      switch (e.key) {
        case 'Escape':
          e.preventDefault()
          e.stopPropagation()
          leaveFigure(fig)
          return
        case 'Delete':
        case 'Backspace':
          e.preventDefault()
          deleteFigure()
          return
        case 'Enter': {
          e.preventDefault()
          beforeStruct()
          let p = fig.nextElementSibling
          if (!p || p.tagName === 'FIGURE') {
            p = newParagraph()
            fig.after(p)
            commit('struct')
          }
          clearSelection()
          c.focus({ preventScroll: true })
          placeCaretAtStart(p)
          return
        }
        case 'ArrowDown':
        case 'ArrowRight': {
          e.preventDefault()
          const next = fig.nextElementSibling as HTMLElement | null
          if (next?.tagName === 'FIGURE') selectFigure(next)
          else leaveFigure(fig, 'next')
          return
        }
        case 'ArrowUp':
        case 'ArrowLeft': {
          e.preventDefault()
          const prev = fig.previousElementSibling as HTMLElement | null
          if (prev?.tagName === 'FIGURE') selectFigure(prev)
          else if (prev) leaveFigure(fig, 'prev')
          else {
            beforeStruct()
            const p = newParagraph()
            fig.before(p)
            commit('struct')
            clearSelection()
            c.focus({ preventScroll: true })
            placeCaretAtStart(p)
          }
          return
        }
      }
      return
    }

    // From text onto an image: arrows (and Backspace/Delete) at the edge of a block select the image next to it.
    if (e.shiftKey || mod || e.altKey) return
    const sel = window.getSelection()
    if (!sel || !sel.isCollapsed) return
    const block = topLevelChild(c, sel.focusNode)
    if (!block || block.tagName === 'FIGURE') return
    const prev = block.previousElementSibling as HTMLElement | null
    const next = block.nextElementSibling as HTMLElement | null
    const goNext = (e.key === 'ArrowRight' && caretAtBoundary(block, 'end')) || (e.key === 'ArrowDown' && caretOnEdgeLine(block, 'last')) || (e.key === 'Delete' && caretAtBoundary(block, 'end'))
    const goPrev = (e.key === 'ArrowLeft' && caretAtBoundary(block, 'start')) || (e.key === 'ArrowUp' && caretOnEdgeLine(block, 'first')) || (e.key === 'Backspace' && caretAtBoundary(block, 'start'))
    if (goNext && next?.tagName === 'FIGURE') {
      e.preventDefault()
      selectFigure(next)
    } else if (goPrev && prev?.tagName === 'FIGURE') {
      e.preventDefault()
      selectFigure(prev)
    }
  }

  const onContentClick = (e: React.MouseEvent) => {
    const fig = figureOf(e.target)
    if (fig && editable && !isUploading(fig)) selectFigure(fig)
    else if (selected) clearSelection()
  }

  const onContentFocus = (e: React.FocusEvent) => {
    if (!editable) return
    const fig = figureOf(e.target)
    if (fig && e.target === fig) selectFigure(fig)
    else exec('defaultParagraphSeparator', 'p')
  }

  const onRootBlur = (e: React.FocusEvent) => {
    if (!rootRef.current?.contains(e.relatedTarget as Node | null)) clearSelection()
  }

  /* ---------------------------------------------------------------- drag & drop */

  const computeDrop = (clientY: number) => {
    const c = contentRef.current
    const body = bodyRef.current
    if (!c || !body) return
    const kids = Array.from(c.children).filter((k) => k !== dragFig.current && !isUploading(k))
    const top = body.getBoundingClientRect().top
    let before: Element | null = null
    let index = kids.length
    for (let i = 0; i < kids.length; i++) {
      const r = kids[i].getBoundingClientRect()
      if (clientY < r.top + r.height / 2) {
        before = kids[i]
        index = i
        break
      }
    }
    dropBefore.current = before
    let y: number
    if (before) {
      const rb = before.getBoundingClientRect()
      const prev = kids[index - 1]
      y = prev ? (prev.getBoundingClientRect().bottom + rb.top) / 2 : rb.top
    } else {
      const last = kids[kids.length - 1]
      y = last ? last.getBoundingClientRect().bottom : top
    }
    setDropY(y - top)
  }

  const endDrag = () => {
    dragFig.current?.classList.remove('is-dragging')
    dragFig.current = null
    textDrag.current = null
    dropBefore.current = null
    setDropY(null)
  }

  const onDragStart = (e: ReactDragEvent) => {
    if (!editable) return
    const fig = figureOf(e.target)
    if (fig && !isUploading(fig)) {
      dragFig.current = fig
      fig.classList.add('is-dragging')
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', ' ')
    } else {
      const sel = window.getSelection()
      textDrag.current = sel && sel.rangeCount && !sel.isCollapsed ? sel.getRangeAt(0).cloneRange() : null
    }
  }

  const hasFiles = (e: ReactDragEvent) => Array.from(e.dataTransfer.types).includes('Files')

  const onDragOver = (e: ReactDragEvent) => {
    if (!editable) return
    if (dragFig.current) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      computeDrop(e.clientY)
    } else if (hasFiles(e) && onUploadRef.current) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
      computeDrop(e.clientY)
    } else {
      e.preventDefault() // text and other content: handled (sanitised) in onDrop
    }
  }

  const onDragLeave = (e: ReactDragEvent) => {
    if (!bodyRef.current?.contains(e.relatedTarget as Node | null)) setDropY(null)
  }

  const onDrop = (e: ReactDragEvent) => {
    if (!editable) return
    e.preventDefault()
    setDropY(null)
    const c = contentRef.current
    if (!c) return

    if (dragFig.current) {
      const fig = dragFig.current
      const before = dropBefore.current
      beforeStruct()
      c.insertBefore(fig, before && before.parentNode === c ? before : null)
      endDrag()
      commit('struct')
      selectFigure(fig)
      return
    }

    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'))
    if (files.length) {
      const before = dropBefore.current
      dropBefore.current = null
      insertFiles(files, { before: before && before.parentNode === c ? before : null, replace: null })
      return
    }

    const html = e.dataTransfer.getData('text/html')
    const text = e.dataTransfer.getData('text/plain')
    if (!html && !text) return
    const target = rangeFromPoint(e.clientX, e.clientY)
    if (!target || !c.contains(target.startContainer)) return
    const source = textDrag.current
    textDrag.current = null
    if (source) {
      // Moving text inside the editor: ignore a drop onto itself, otherwise take it out of its old place.
      const inSource = source.comparePoint(target.startContainer, target.startOffset) === 0
      if (inSource) return
      beforeStruct()
      source.deleteContents()
    }
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(target)
    insertContent(html, text)
  }

  /* ---------------------------------------------------------------- file picker */

  const onFilesPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    const c = contentRef.current
    let pos = pickPosition.current ?? positionFromCaret()
    pickPosition.current = null
    if (pos.before && c && pos.before.parentNode !== c) pos = { before: null, replace: pos.replace }
    insertFiles(files, pos)
  }

  /* ---------------------------------------------------------------- render */

  const describedBy = error || hint ? `${fieldId}-msg` : undefined
  const showImageBar = !!selected && !!info && editable

  return (
    <div className={['md-field', 'md-rte-field', error ? 'is-invalid' : '', className ?? ''].filter(Boolean).join(' ')}>
      {label && (
        <span className="md-label" id={`${fieldId}-label`} onClick={() => contentRef.current?.focus()}>
          {label}
          {optional && <span className="md-label__optional"> {typeof optional === 'string' ? optional : '(optional)'}</span>}
        </span>
      )}
      <div
        ref={rootRef}
        className={['md-rte', error ? 'is-invalid' : '', disabled ? 'is-disabled' : '', readOnly ? 'is-readonly' : ''].filter(Boolean).join(' ')}
        onBlur={onRootBlur}
      >
        {editable && toolList.length > 0 && (
          <div role="toolbar" aria-label="Formatting" aria-controls={fieldId} className="md-rte__toolbar" onKeyDown={onToolbarKeyDown}>
            {(() => {
              let n = -1
              return tools.map((t, i) => {
                if (t === '|') return <span key={`sep${i}`} className="md-rte__sep" role="separator" aria-orientation="vertical" />
                n += 1
                const idx = n
                return (
                  <IconButton
                    key={t}
                    ref={(el) => {
                      toolRefs.current[idx] = el
                    }}
                    icon={TOOL_ICON[t]}
                    label={TOOL_LABEL[t]}
                    size="sm"
                    className="md-rte__tool"
                    tabIndex={idx === stopIdx ? 0 : -1}
                    aria-pressed={NOT_TOGGLES.includes(t) ? undefined : !!fmt[t] && !selected}
                    aria-keyshortcuts={TOOL_KEYS[t]}
                    disabled={toolDisabled(t)}
                    onMouseDown={(e) => e.preventDefault()}
                    onFocus={() => setRovingIdx(idx)}
                    onClick={() => onToolClick(t)}
                  />
                )
              })
            })()}
          </div>
        )}

        {uploadError && (
          <div className="tf-rte__notice">
            <Alert tone="danger" title="Image not added" onClose={() => setUploadError(null)} closeLabel="Dismiss">
              {uploadError}
            </Alert>
          </div>
        )}

        {link && (
          <div className="md-rte__linkbar" role="group" aria-label="Link">
            <div className="md-input-wrap md-input-wrap--sm md-rte__linkfield">
              <input
                ref={linkInputRef}
                type="url"
                className="md-input"
                aria-label="Link address"
                placeholder="https://"
                value={link.url}
                onChange={(e) => setLink({ ...link, url: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    applyLink()
                  } else if (e.key === 'Escape') {
                    e.preventDefault()
                    e.stopPropagation()
                    cancelLink()
                  }
                }}
              />
            </div>
            <Button size="sm" onClick={applyLink}>Apply</Button>
            {link.existing && <Button size="sm" variant="ghost" onClick={removeLink}>Remove link</Button>}
            <IconButton icon="x" size="sm" label="Cancel" onClick={cancelLink} />
          </div>
        )}

        {showImageBar && info && selected && (
          <div
            className="md-rte__linkbar tf-rte__imagebar"
            role="group"
            aria-label="Image settings"
            onMouseDown={(e) => {
              if (!(e.target as HTMLElement).closest('input,button,label')) e.preventDefault()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                leaveFigure(selected)
              }
            }}
          >
            <ToggleButtonGroup
              label="Image alignment"
              size="sm"
              items={ALIGN_ITEMS}
              value={info.align}
              onChange={(v) => v && patchFigure({ align: v as FigureAlign })}
            />
            <ToggleButtonGroup
              label="Image size"
              size="sm"
              items={SIZE_ITEMS}
              value={info.size}
              onChange={(v) => v && patchFigure({ size: v as FigureSize })}
            />
            <TextField
              size="sm"
              label="Alt text"
              className="tf-rte__imgfield"
              value={info.alt}
              placeholder="Describe the image"
              error={info.alt.trim() ? undefined : 'Alt text is required.'}
              onChange={(e) => patchFigure({ alt: e.target.value })}
            />
            <TextField
              size="sm"
              label="Caption"
              optional
              className="tf-rte__imgfield"
              value={info.caption}
              onChange={(e) => patchFigure({ caption: e.target.value })}
            />
            <div className="tf-rte__imgactions">
              <IconButton icon="arrow-up" size="sm" label="Move image up" disabled={!info.canUp} onClick={() => moveFigure(-1)} />
              <IconButton icon="arrow-down" size="sm" label="Move image down" disabled={!info.canDown} onClick={() => moveFigure(1)} />
              <IconButton icon="trash-2" size="sm" variant="danger" label="Delete image" onClick={deleteFigure} />
            </div>
          </div>
        )}

        <div ref={bodyRef} className="tf-rte__body">
          <div
            ref={contentRef}
            id={fieldId}
            role="textbox"
            aria-multiline="true"
            aria-labelledby={label ? `${fieldId}-label` : labelledBy}
            aria-label={label || labelledBy ? undefined : ariaLabel}
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
            aria-readonly={readOnly || undefined}
            aria-disabled={disabled || undefined}
            aria-placeholder={placeholder}
            data-placeholder={placeholder}
            contentEditable={editable}
            suppressContentEditableWarning
            tabIndex={disabled ? -1 : 0}
            className={['md-rte__content', 'md-richtext', 'tf-report', empty ? 'is-empty' : ''].filter(Boolean).join(' ')}
            style={{ minHeight }}
            onInput={onInput}
            onPaste={onPaste}
            onKeyDown={onContentKeyDown}
            onKeyUp={refreshFormats}
            onMouseUp={refreshFormats}
            onClick={onContentClick}
            onFocus={onContentFocus}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onDragEnd={endDrag}
          />
          {dropY !== null && <div className="tf-drop-line" style={{ top: dropY }} aria-hidden="true" />}
        </div>

        {uploads.map((u) =>
          createPortal(
            <>
              <Spinner size="sm" tone="brand" label={`Uploading ${u.name}`} />
              <span className="tf-figure__progress" aria-hidden="true">{u.progress}%</span>
            </>,
            u.el,
            u.id,
          ),
        )}
      </div>

      {hasUpload && editable && (
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg"
          multiple
          hidden
          tabIndex={-1}
          aria-hidden="true"
          onChange={onFilesPicked}
        />
      )}

      {error ? (
        <p className="md-field__error" id={`${fieldId}-msg`}>
          <Icon name="circle-alert" size={16} />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="md-field__hint" id={`${fieldId}-msg`}>{hint}</p>
      ) : null}
    </div>
  )
}
