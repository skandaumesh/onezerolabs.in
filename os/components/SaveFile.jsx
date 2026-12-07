'use client'

import { Download } from 'lucide-react'

/**
 * Download. Inside the phone app the file goes straight to the app, which saves it to
 * Downloads and offers to open it: a plain link went through Android's download manager,
 * which worked silently, so on some phones a tap seemed to do nothing. Anywhere else,
 * and in an older app without saveFile, it is an ordinary download link.
 */
export function SaveFile({ href, fileName, type = 'application/pdf', className }) {
  const save = (e) => {
    const app = window.OZLAndroid
    if (typeof app?.saveFile !== 'function') return
    e.preventDefault()
    app.saveFile(new URL(href, window.location.href).href, fileName, type)
  }

  return (
    <a href={href} download={fileName} onClick={save} className={className}>
      <Download size={16} aria-hidden="true" />
      Download
    </a>
  )
}
