'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ClientSideSuspense, LiveblocksProvider, RoomProvider, useErrorListener, useOthers, useRoom, useStatus, useSyncStatus } from '@liveblocks/react/suspense'
import { useIsEditorReady, useLiveblocksExtension } from '@liveblocks/react-tiptap'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Bold, ChevronLeft, Heading2, Italic, List, ListChecks, ListOrdered, Redo2, Strikethrough, TextQuote, Undo2 } from 'lucide-react'
import { saveDoc } from '@/lib/actions/docs'

// How long after the last keystroke the saved copy is updated, and the most it
// waits while someone types without a pause.
const SAVE_AFTER_MS = 1200
const SAVE_AT_LEAST_EVERY_MS = 8000

/** The title, the preview for the list, and the whole doc, as saved in the OS. */
const snapshotOf = (editor) => {
  const doc = editor.state.doc
  const first = doc.firstChild
  return {
    title: first?.textContent ?? '',
    preview: first ? doc.textBetween(first.nodeSize, doc.content.size, ' ', ' ').slice(0, 400) : '',
    content: editor.getJSON(),
  }
}

/** Someone else's typing arrives as a change too. The person who typed it saves it, so this one doesn't. */
const isMine = (transaction) => {
  const sync = transaction.getMeta('y-sync$')
  return !sync?.isChangeOrigin || sync.isUndoRedoOperation
}

/**
 * A doc, written together. Everyone in it types into the same page and sees the
 * others' words and cursors as they type, through Liveblocks. The top bar shows
 * who else is here, and `actions` (sharing) sits at its end.
 */
export function DocEditor({ docId, room, back, saved, initialContent, actions }) {
  return (
    // The free plan's "Powered by Liveblocks" badge goes over the logo, the one
    // corner where it covers nothing you tap: tabs, the mic and Profile are
    // in the others. Closing a tab with typing still on its way asks first.
    <LiveblocksProvider authEndpoint="/api/liveblocks-auth" throttle={16} badgeLocation="top-left" preventUnsavedChanges>
      <RoomProvider id={room} initialPresence={{}}>
        <Problem>
          <ClientSideSuspense fallback={<Frame back={back} actions={actions} status="Opening…" />}>
            <LiveDoc docId={docId} back={back} saved={saved} initialContent={initialContent} actions={actions} />
          </ClientSideSuspense>
        </Problem>
      </RoomProvider>
    </LiveblocksProvider>
  )
}

/**
 * If the room can't be joined, says so instead of loading forever. Liveblocks
 * retries a dropped connection by itself; it gives up only when it is refused,
 * such as when this person has been taken off the doc.
 */
function Problem({ children }) {
  const [failed, setFailed] = useState(false)
  const status = useStatus()
  useErrorListener((error) => {
    if (error.context?.type === 'ROOM_CONNECTION_ERROR') setFailed(true)
  })
  if (!failed || status !== 'disconnected') return children
  return (
    <div role="alert" className="card-surface rounded-card bg-surface px-5 py-10 text-center">
      <p className="text-body font-medium text-ink">Couldn’t open this doc</p>
      <p className="mx-auto mt-1 max-w-md text-sub text-muted">You may have been taken off it, or the connection dropped. Go back to Docs and try again.</p>
    </div>
  )
}

/** The top bar and an empty page, while the doc loads. */
function Frame({ back, actions, status, people = null, toolbar = null, children = null }) {
  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <Link href={back.href} className="press -ml-1.5 inline-flex min-h-11 items-center gap-0.5 text-body text-accent md:text-sub">
          <ChevronLeft size={20} strokeWidth={2.25} aria-hidden="true" />
          {back.label}
        </Link>
        <div className="flex min-w-0 items-center gap-2">
          <span role="status" className="truncate text-foot text-muted">
            {status}
          </span>
          {people}
          {actions}
        </div>
      </div>
      {toolbar}
      <div className="card-surface rounded-card bg-surface px-5 pb-10 pt-6 md:px-12 md:pb-16 md:pt-10">
        {children ?? <div className="skeleton h-[55vh]" aria-hidden="true" />}
      </div>
    </>
  )
}

function LiveDoc({ docId, back, saved, initialContent, actions }) {
  // No `initialContent` here: Liveblocks would paste it over the live text on the
  // first open after the doc was written, and the OS's copy can be seconds old.
  // useSaveCopy fills an empty room back itself, and only when that is safe.
  const liveblocks = useLiveblocksExtension({ comments: false, mentions: false })
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      liveblocks,
      // Liveblocks keeps the undo history, so each person undoes only their own typing.
      StarterKit.configure({ undoRedo: false, heading: { levels: [2, 3] }, link: { openOnClick: true, autolink: true, defaultProtocol: 'https' } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: ({ pos }) => (pos === 0 ? 'Title' : 'Write your ideas. Everyone in this doc sees them as you type.') }),
    ],
    editorProps: { attributes: { class: 'doc-text', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Doc' } },
  })
  const ready = useIsEditorReady()
  useSaveCopy(editor, ready, docId, saved, initialContent)

  return (
    <Frame back={back} actions={actions} status={<LiveStatus />} people={<People />} toolbar={editor && <Toolbar editor={editor} />}>
      <EditorContent editor={editor} />
    </Frame>
  )
}

/**
 * Keeps the OS's copy of the doc up to date: a moment after this person stops
 * typing, when they leave, and once on opening if the list's title is behind.
 * If the room opens empty while the OS has the doc, it fills the room back.
 */
function useSaveCopy(editor, ready, docId, saved, copy) {
  const room = useRoom()
  const timer = useRef(null)
  const since = useRef(0)
  const last = useRef({ title: saved.title, preview: saved.preview })

  useEffect(() => {
    if (!editor || !ready) return
    const flush = () => {
      clearTimeout(timer.current)
      timer.current = null
      since.current = 0
      let snap
      try {
        snap = snapshotOf(editor)
      } catch {
        return // The editor has already closed.
      }
      last.current = { title: snap.title.trim(), preview: snap.preview.trim() }
      saveDoc(docId, snap).catch(() => {})
    }
    const changed = ({ transaction }) => {
      if (!isMine(transaction)) return
      const now = Date.now()
      since.current ||= now
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, now - since.current > SAVE_AT_LEAST_EVERY_MS ? 0 : SAVE_AFTER_MS)
    }
    const leaving = () => document.visibilityState === 'hidden' && timer.current && flush()

    const lineOf = (s) => s.replace(/\s+/g, ' ').trim()
    const copyHasText = Boolean(copy && (lineOf(saved.title) || lineOf(saved.preview)))
    if (editor.isEmpty && copyHasText) {
      // The room is empty but the OS has the doc: its room was lost, or Liveblocks
      // was switched to a new project. Only someone alone in it fills it back, so
      // two people opening it together can't both paste it in. Never saved over
      // the copy, and kept out of undo.
      if (room.getOthers().length === 0) editor.chain().setMeta('addToHistory', false).setContent(copy).run()
    } else {
      // Someone may have typed and left before their copy was saved.
      const now = snapshotOf(editor)
      if (lineOf(now.title) !== lineOf(last.current.title) || !lineOf(last.current.preview).startsWith(lineOf(now.preview).slice(0, 200))) flush()
    }

    editor.on('update', changed)
    document.addEventListener('visibilitychange', leaving)
    return () => {
      editor.off('update', changed)
      document.removeEventListener('visibilitychange', leaving)
      if (timer.current) flush()
    }
  }, [editor, ready, docId])
}

/** Saved, or still sending, or reconnecting: as Google Docs says beside the title. */
function LiveStatus() {
  const status = useStatus()
  const sync = useSyncStatus({ smooth: true })
  if (status === 'reconnecting' || status === 'disconnected') return <span className="text-soon">Reconnecting…</span>
  return sync === 'synchronizing' ? 'Saving…' : 'Saved'
}

/** The faces of everyone else here right now, each ringed in their cursor colour. */
function People() {
  const others = useOthers()
  const seen = new Map()
  for (const o of others) if (o.id && !seen.has(o.id)) seen.set(o.id, o.info ?? {})
  const people = [...seen.entries()]
  if (!people.length) return null
  const shown = people.slice(0, 3)
  const names = people.map(([, info]) => info.name).filter(Boolean)
  return (
    <span className="flex shrink-0 items-center" aria-label={`Here now: ${names.join(', ')}`} role="img">
      {shown.map(([id, info]) => (
        <span key={id} title={info.name} className="-ml-1.5 rounded-full p-[2px] first:ml-0" style={{ background: info.color }}>
          {info.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={info.avatar} alt="" className="h-7 w-7 rounded-full border-2 border-surface bg-fill object-cover" />
          ) : (
            <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-surface text-foot font-semibold text-white" style={{ background: info.color }}>
              {(info.name ?? '?').trim().charAt(0).toUpperCase()}
            </span>
          )}
        </span>
      ))}
      {people.length > shown.length && <span className="ml-1 text-foot text-muted">+{people.length - shown.length}</span>}
    </span>
  )
}

const TOOLS = [
  // A phone has room for nine buttons, so Redo is on computers only.
  { key: 'undo', label: 'Undo', icon: Undo2, run: (c) => c.undo(), phoneGap: true },
  { key: 'redo', label: 'Redo', icon: Redo2, run: (c) => c.redo(), gap: true, wide: true },
  { key: 'heading', label: 'Heading', icon: Heading2, run: (c) => c.toggleHeading({ level: 2 }) },
  { key: 'bold', label: 'Bold', icon: Bold, run: (c) => c.toggleBold() },
  { key: 'italic', label: 'Italic', icon: Italic, run: (c) => c.toggleItalic() },
  { key: 'strike', label: 'Strikethrough', icon: Strikethrough, run: (c) => c.toggleStrike(), gap: true },
  { key: 'bulletList', label: 'Bulleted list', icon: List, run: (c) => c.toggleBulletList() },
  { key: 'orderedList', label: 'Numbered list', icon: ListOrdered, run: (c) => c.toggleOrderedList() },
  { key: 'taskList', label: 'Checklist', icon: ListChecks, run: (c) => c.toggleTaskList() },
  { key: 'blockquote', label: 'Quote', icon: TextQuote, run: (c) => c.toggleBlockquote() },
]

/** Formatting, kept in reach above the page as it scrolls. */
function Toolbar({ editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      undo: e.can().undo(),
      redo: e.can().redo(),
      heading: e.isActive('heading', { level: 2 }),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      strike: e.isActive('strike'),
      bulletList: e.isActive('bulletList'),
      orderedList: e.isActive('orderedList'),
      taskList: e.isActive('taskList'),
      blockquote: e.isActive('blockquote'),
    }),
  })
  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="glass sticky top-[env(safe-area-inset-top)] z-20 -mx-4 mb-3 flex items-center gap-0.5 overflow-x-auto px-2 py-1.5 [scrollbar-width:none] md:mx-0 md:rounded-full"
    >
      {TOOLS.map(({ key, label, icon: Icon, run, gap, phoneGap, wide }) => {
        const toggle = key !== 'undo' && key !== 'redo'
        const divider = gap
          ? 'mr-1.5 border-r border-[var(--line)] pr-1.5'
          : phoneGap
            ? 'max-sm:mr-1.5 max-sm:border-r max-sm:border-[var(--line)] max-sm:pr-1.5'
            : ''
        return (
          <span key={key} className={`flex shrink-0 items-center ${divider} ${wide ? 'max-sm:hidden' : ''}`}>
            <button
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={toggle ? state[key] : undefined}
              disabled={!toggle && !state[key]}
              // Keeps the keyboard up on a phone: the button never takes focus from the text.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(editor.chain().focus()).run()}
              className={`press flex h-10 w-9 items-center justify-center rounded-full disabled:opacity-30 sm:w-10 ${
                toggle && state[key] ? 'bg-accent-fill text-white' : 'text-ink hover:bg-fill'
              }`}
            >
              <Icon size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </span>
        )
      })}
    </div>
  )
}
