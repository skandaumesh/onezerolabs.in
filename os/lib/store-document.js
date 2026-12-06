import 'server-only'

import { createHash } from 'node:crypto'
import { logChange } from '@/lib/audit'
import { tx } from '@/lib/db.mjs'
import { checkFile, cleanName, freeName, MAX_FILE_BYTES, MAX_FILE_MB } from '@/lib/documents.mjs'

/**
 * Saves an uploaded file into a person's own documents ({ personId }) or a
 * project's documentation ({ projectId }), with the same checks as the
 * Documents page: size, a real file of an allowed type, and a free name. The
 * same file uploaded twice to the same place is left alone. The caller checks
 * that the uploader may put files there.
 */
export async function storeDocument(user, file, { personId = null, projectId = null }) {
  if (!file || typeof file === 'string') return { error: 'Choose a file to upload.' }
  const name = cleanName(file.name) ?? 'Untitled'
  if (file.size > MAX_FILE_BYTES) return { error: `${name} is over ${MAX_FILE_MB} MB.` }

  const bytes = Buffer.from(await file.arrayBuffer())
  const checked = checkFile(name, bytes)
  if (checked.error) return { error: checked.error }
  const sha256 = createHash('sha256').update(bytes).digest('hex')

  try {
    return await tx(async (t) => {
      const home = `person_id IS NOT DISTINCT FROM $1::uuid AND project_id IS NOT DISTINCT FROM $2::uuid AND folder_id IS NULL`
      const [same] = await t.query(`SELECT name FROM documents WHERE ${home} AND sha256 = $3`, [personId, projectId, sha256])
      if (same) return { ok: true, skipped: true, name: same.name }

      const taken = await t.query(`SELECT name FROM documents WHERE ${home}`, [personId, projectId])
      const finalName = freeName(name, taken.map((r) => r.name))
      const [row] = await t.query(
        `INSERT INTO documents (person_id, project_id, name, mime, size, sha256, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [personId, projectId, finalName, checked.mime, bytes.length, sha256, user.id]
      )
      await t.query('INSERT INTO document_files (document_id, data) VALUES ($1, $2)', [row.id, bytes])
      await logChange(t, user, {
        action: 'create',
        entity: 'document',
        entityId: row.id,
        summary: `Uploaded ${finalName}`,
        after: { name: finalName, person_id: personId, project_id: projectId, size: bytes.length },
      })
      return { ok: true, id: row.id, name: finalName }
    })
  } catch (e) {
    if (e?.code === '23505') return { error: `${name} couldn’t be saved just then. Try it again.` }
    throw e
  }
}
