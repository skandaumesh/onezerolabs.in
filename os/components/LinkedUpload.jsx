'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CloudUpload, X } from 'lucide-react'
import { ProblemAlert } from '@/components/Alert'
import { showBanner } from '@/components/Banner'
import { useSheet } from '@/components/Sheet'
import { BUTTON_PRIMARY, Field, Select } from '@/components/ui'
import { ACCEPT, formatBytes, MAX_FILE_BYTES, MAX_FILE_MB, typeOfName } from '@/lib/documents.mjs'

const problemWith = (file) => {
  if (!typeOfName(file.name)) return 'This kind of file can’t be stored.'
  if (file.size > MAX_FILE_BYTES) return `Over ${MAX_FILE_MB} MB.`
  return null
}

/**
 * Uploads files one at a time to `action`, with `fields` sent alongside each
 * (such as person_id or project_id). With `places`, the person picks where the
 * files go, sent as "where". Goes in a sheet.
 */
export function LinkedUpload({ action, fields = {}, places = null }) {
  const sheet = useSheet()
  const router = useRouter()
  const [files, setFiles] = useState([])
  const [busy, setBusy] = useState(null)
  const [problem, setProblem] = useState(null)

  const add = (list) => {
    const picked = [...list]
    setFiles((current) => {
      const seen = new Set(current.map((f) => `${f.name}:${f.size}`))
      return [...current, ...picked.filter((f) => !seen.has(`${f.name}:${f.size}`))]
    })
  }
  const ready = files.filter((f) => !problemWith(f))

  const onSubmit = async (e) => {
    e.preventDefault()
    if (!ready.length || busy) return
    const where = new FormData(e.currentTarget).get('where')
    const failed = []
    const skipped = []
    let saved = 0
    for (let i = 0; i < ready.length; i++) {
      setBusy({ done: i, total: ready.length })
      const data = new FormData()
      data.set('file', ready[i])
      for (const [k, v] of Object.entries(fields)) data.set(k, v)
      if (where) data.set('where', where)
      try {
        const result = await action(null, data)
        if (result?.error) failed.push({ file: ready[i], reason: result.error })
        else if (result?.skipped) skipped.push(result.name)
        else saved++
      } catch {
        failed.push({ file: ready[i], reason: `${ready[i].name} couldn’t be sent. Check the connection and try again.` })
      }
    }
    setBusy(null)
    if (saved) {
      showBanner(saved === 1 ? 'File uploaded' : `${saved} files uploaded`)
      router.refresh()
    }
    if (failed.length || skipped.length) {
      // Keep what failed, so trying again is one tap.
      setFiles(failed.map((f) => f.file))
      setProblem({
        title: failed.length ? (saved ? 'Some Files Weren’t Uploaded' : 'Couldn’t Upload') : 'Already Here',
        message: [...failed.map((f) => f.reason), ...skipped.map((name) => `${name} is already here, so it wasn’t added again.`)].join('\n'),
      })
    } else {
      setFiles([])
      sheet?.close()
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 px-4 pb-4 pt-1">
      <label className="relative flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line bg-field px-4 py-6 text-center has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
        <CloudUpload size={30} strokeWidth={1.75} className="mb-1 text-accent" aria-hidden="true" />
        <span className="text-body font-semibold text-ink">Choose files</span>
        <span className="text-foot text-muted">PDF, Word, Excel, PowerPoint, images or zip, up to {MAX_FILE_MB} MB each.</span>
        <input
          type="file"
          multiple
          accept={ACCEPT}
          aria-label="Choose files"
          onChange={(e) => {
            add(e.target.files)
            e.target.value = ''
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>

      {files.length > 0 && (
        <ul aria-label="Chosen files" className="rows overflow-hidden rounded-2xl bg-field">
          {files.map((file) => {
            const issue = problemWith(file)
            return (
              <li key={`${file.name}:${file.size}`} className="flex items-center gap-2 py-1.5 pl-3.5 pr-1">
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sub text-ink">{file.name}</span>
                  <span className={`block text-foot ${issue ? 'text-late' : 'text-muted'}`}>{issue ?? formatBytes(file.size)}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setFiles((current) => current.filter((f) => f !== file))}
                  className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted"
                >
                  <X size={17} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {places && (
        <Field label="Goes into">
          <Select name="where" options={places} defaultValue={places[0]?.value} />
        </Field>
      )}

      <button type="submit" disabled={!ready.length || Boolean(busy)} className={`${BUTTON_PRIMARY} w-full disabled:opacity-50`}>
        {busy ? `Uploading ${busy.done + 1} of ${busy.total}…` : ready.length > 1 ? `Upload ${ready.length} files` : 'Upload'}
      </button>
      {problem && <ProblemAlert {...problem} onClose={() => setProblem(null)} />}
    </form>
  )
}
