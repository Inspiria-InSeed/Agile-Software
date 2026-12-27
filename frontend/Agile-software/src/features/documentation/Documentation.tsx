import { useCallback, useRef, useState } from 'react'
import { FileText, Plus, Upload, X } from 'lucide-react'
import { api, date, type Project, type DocumentRecord } from '../../api/workspace'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import RequestState from '../../components/common/RequestState'
import { errorMessage, useResource } from '../../components/common/useResource'

const MAX_BYTES = 10 * 1024 * 1024
const allowed = /\.(pdf|docx|xlsx|pptx|txt)$/i
const fileSize = (size: number) => size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.ceil(size / 1024))} KB`

function AddDocumentationModal({ project, onClose, onAdd }: { project: Project; onClose: () => void; onAdd: () => void }) {
  const [files, setFiles] = useState<File[]>([])
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  function queue(fileList: FileList | null) {
    if (!fileList || busy) return
    const next = new Map(files.map((file) => [`${file.name}:${file.size}:${file.lastModified}`, file]))
    for (const file of Array.from(fileList)) {
      if (!allowed.test(file.name) || file.size === 0 || file.size > MAX_BYTES) {
        setError(`${file.name}: use an approved format and a non-empty file up to 10 MB.`)
        return
      }
      next.set(`${file.name}:${file.size}:${file.lastModified}`, file)
    }
    if (next.size > 5) { setError('You can upload at most five files at once.'); return }
    setError(''); setFiles([...next.values()])
  }
  async function submit() {
    if (busy || !files.length) return
    setBusy(true); setError('')
    try { await api.upload(project.id, files); onAdd() }
    catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }
  return <Modal title="Add documentation" subtitle={`${project.title} (${project.key})`} onClose={onClose} labelledBy="add-document" busy={busy}>
    <div className="modal-body">
      <div className={`upload-dropzone${dragging ? ' dragging' : ''}`} onDragOver={(e) => { e.preventDefault(); if (!busy) setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={(e) => { e.preventDefault(); setDragging(false); queue(e.dataTransfer.files) }}>
        <span className="upload-icon"><Upload size={24}/></span><strong>Drag and drop files here</strong>
        <button className="inline-button browse-files" type="button" disabled={busy} onClick={() => input.current?.click()}>Browse files</button>
        <small>PDF, DOCX, XLSX, PPTX, TXT · up to five files, 10 MB each</small>
        <input ref={input} hidden type="file" multiple accept=".pdf,.docx,.xlsx,.pptx,.txt" disabled={busy} aria-label="Browse files to upload" onChange={(e) => { queue(e.target.files); e.target.value = '' }}/>
      </div>
      <div className="queued-files">{files.map((file) => <div className="queued-file" key={`${file.name}:${file.size}:${file.lastModified}`}><FileText size={20}/><span><strong>{file.name}</strong><small>{fileSize(file.size)}</small></span><button type="button" className="icon-button" disabled={busy} aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((item) => item !== file))}><X size={17}/></button></div>)}</div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <footer className="modal-footer"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="button button-primary" disabled={busy || !files.length} onClick={() => void submit()}>{busy ? 'Uploading…' : 'Upload files'}</button></footer>
    </div>
  </Modal>
}

export default function Documentation({ project, onChange }: { project: Project; onChange: () => void }) {
  const load = useCallback(() => api.documents(project.id), [project.id])
  const documents = useResource(load)
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [downloading, setDownloading] = useState<string | null>(null)
  const [error, setError] = useState('')
  async function download(document: DocumentRecord) {
    if (downloading) return
    setDownloading(document.id); setError('')
    try {
      const file = await api.download(project.id, document.id)
      const url = URL.createObjectURL(file)
      const anchor = window.document.createElement('a')
      anchor.href = url; anchor.download = document.filename
      window.document.body.append(anchor); anchor.click(); anchor.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) { setError(errorMessage(err)) }
    finally { setDownloading(null) }
  }
  const shown = documents.data?.filter((doc) => doc.filename.toLowerCase().includes(query.toLowerCase())) ?? []
  return <div className="feature-page">
    <div className="page-heading"><h2>Documentation</h2>{!project.archivedAt && <button className="button button-primary" onClick={() => setAdding(true)}><Plus size={17}/> Add documentation</button>}</div>
    <RequestState {...documents} retry={documents.reload}/>
    {error && <p className="inline-error" role="alert">{error}</p>}
    {documents.data && <section className="panel-card">
      <SearchInput id="docs-search" value={query} onChange={setQuery} placeholder="Search documents…"/>
      <div className="table-scroll">
        <table className="data-table documents-table" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Document</th>
              <th scope="col" role="columnheader">Added by</th>
              <th scope="col" role="columnheader">Date added</th>
              <th scope="col" role="columnheader">Size</th>
            </tr>
          </thead>
          <tbody role="rowgroup">{shown.map((document) =>
            <tr role="row" key={document.id}>
              <td role="cell"><span className="doc-title"><FileText size={19}/><button className="document-link" disabled={Boolean(downloading)} onClick={() => void download(document)}>{downloading === document.id ? 'Downloading…' : document.filename}</button></span></td>
              <td role="cell" data-label="Added by">{document.uploader?.name ?? 'Unknown'}</td>
              <td role="cell" data-label="Date added">{date(document.createdAt)}</td>
              <td role="cell" data-label="Size">{fileSize(document.sizeBytes)}</td>
            </tr>)}
          </tbody>
        </table>
      {!shown.length && <p className="empty-state">No documents found.</p>}</div>
    </section>}
    {adding && <AddDocumentationModal project={project} onClose={() => setAdding(false)} onAdd={() => { setAdding(false); documents.reload(); onChange() }}/>}
  </div>
}
