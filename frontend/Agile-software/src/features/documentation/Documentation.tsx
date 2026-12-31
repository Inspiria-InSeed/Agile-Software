import { useEffect, useRef, useState } from 'react'
import { Download, FileText, Plus, RefreshCw, Upload, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  addDocumentation, documentError, downloadDocument, validateFiles,
  type DocumentProject, type ProjectDocument,
} from '../../api/docsApi'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import type { DocumentLibrary } from './useProjectDocuments'
import './Documentation.css'

const date = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
const projectLabel = (project: DocumentProject) => `${project.title} (${project.key})`
const fileKey = (file: File) => [file.name, file.size, file.lastModified].join(':')
function fileSize(size: number) {
  return size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.ceil(size / 1024)} KB`
}

function DocumentPreviewModal({ item, project, onClose }: {
  item: ProjectDocument; project: DocumentProject; onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function openFile(asText: boolean) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      const blob = await downloadDocument(project.id, item, controller.signal)
      if (controller.signal.aborted) return
      if (asText) {
        // Render escaped text only. The private endpoint serves binary files as attachments.
        const limit = 64 * 1024
        setPreview(await blob.slice(0, limit).text() + (blob.size > limit ? '\n… Download for the full file.' : ''))
        return
      }
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = item.filename
      document.body.append(link)
      try { link.click() } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 30000)
      }
    } catch (reason) {
      if (!controller.signal.aborted) setError(documentError(reason))
    } finally {
      pending.current = null
      setBusy(false)
    }
  }

  return (
    <Modal title={item.filename} subtitle={projectLabel(project)} onClose={onClose} labelledBy="docs-preview-document-title" className="project-file-modal">
      <div className="modal-body">
        <div className="document-preview-icon"><FileText size={24} /></div>
        <div className="document-preview-details">
          <span><strong>Added by</strong>{item.uploader?.name ?? 'Unknown'}</span>
          <span><strong>Date added</strong>{date.format(new Date(item.createdAt))}</span>
          <span><strong>File size</strong>{fileSize(item.sizeBytes)}</span>
        </div>
        {preview && <pre className="project-file-text">{preview}</pre>}
        {error && <p role="alert" className="inline-error">{error}</p>}
        <footer className="modal-footer">
          <button type="button" className="button button-secondary" onClick={onClose}>Close</button>
          {item.mediaType === 'text/plain' && !preview &&
            <button type="button" className="button button-secondary" disabled={busy} onClick={() => void openFile(true)}>Preview</button>}
          <button type="button" className="button button-primary" disabled={busy} onClick={() => void openFile(false)}>
            <Download size={15} />{busy ? 'Loading…' : 'Download'}
          </button>
        </footer>
      </div>
    </Modal>
  )
}

function AddDocumentationModal({ project, onClose, onAdd }: {
  project: DocumentProject; onClose: () => void; onAdd: (documents: ProjectDocument[]) => void
}) {
  const [files, setFiles] = useState<File[]>([])
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const input = useRef<HTMLInputElement>(null)

  function queueFiles(list: FileList | null) {
    if (!list?.length || pending.current) return
    const queued = new Map(files.map((file) => [fileKey(file), file]))
    for (const file of Array.from(list)) queued.set(fileKey(file), file)
    const next = [...queued.values()]
    const message = validateFiles(next)
    setError(message)
    if (!message) setFiles(next)
  }

  async function submit() {
    if (pending.current || !files.length) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const saved = await addDocumentation(project, files)
      onAdd(saved)
      onClose()
    } catch (reason) {
      setError(documentError(reason))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <Modal title="Add documentation" subtitle={projectLabel(project)} onClose={() => { if (!pending.current) onClose() }} labelledBy="docs-add-document-title">
      <div className="modal-body" aria-busy={busy}>
        <div className={`upload-dropzone${dragging ? ' dragging' : ''}`}
          onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); queueFiles(event.dataTransfer.files) }}>
          <span className="upload-icon"><Upload size={19} /></span>
          <strong>Drag and drop files here</strong>
          <button type="button" disabled={busy} className="inline-button browse-files" onClick={() => input.current?.click()}>Browse files</button>
          <small>PDF, DOCX, XLSX, PPTX or TXT · Up to 5 files · 10 MB each</small>
          <input ref={input} className="visually-hidden" type="file" accept=".pdf,.docx,.xlsx,.pptx,.txt" multiple disabled={busy}
            aria-label="Browse files to upload" onChange={(event) => { queueFiles(event.target.files); event.target.value = '' }} />
        </div>
        {files.length > 0 && <div className="queued-files" aria-label="Files to upload">
          {files.map((file) => <div className="queued-file" key={fileKey(file)}>
            <span className="doc-icon"><FileText size={16} /></span>
            <span><strong>{file.name}</strong><small>{fileSize(file.size)}</small></span>
            <button type="button" className="icon-button" disabled={busy} aria-label={`Remove ${file.name}`}
              onClick={() => { setFiles((current) => current.filter((item) => item !== file)); setError('') }}><X size={16} /></button>
          </div>)}
        </div>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        <footer className="modal-footer">
          <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="button" className="button button-primary" disabled={!files.length || busy} onClick={() => void submit()}>
            <Upload size={15} />{busy ? 'Uploading…' : 'Upload files'}
          </button>
        </footer>
      </div>
    </Modal>
  )
}

export default function Documentation({ library }: { library: DocumentLibrary }) {
  const { project, documents, loading, error } = library
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [previewing, setPreviewing] = useState<ProjectDocument | null>(null)
  const filtered = documents.filter((item) =>
    `${item.filename} ${item.uploader?.name ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  if (!library.signedIn) return (
    <section className="panel-card">
      <h2>Documentation</h2>
      <p>Project files require a real account. <Link className="document-link" to="/sign-in">Sign in</Link></p>
    </section>
  )

  return (
    <div className="feature-page project-files">
      <div className="page-heading">
        <h1>Documentation</h1>
        {project && !project.archivedAt && !error &&
          <button type="button" className="button button-primary" onClick={() => setAdding(true)}><Plus size={17} />Add documentation</button>}
      </div>
      <section className="panel-card">
        <div className="project-file-source">
          <strong>{projectLabel(project)}</strong>
          {!loading && <button className="button button-secondary" type="button" onClick={library.reload}>
            <RefreshCw size={14} />{error ? 'Retry' : 'Refresh'}
          </button>}
        </div>
        {loading && <p className="empty-state" role="status">Loading project files…</p>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        {!loading && !error && project && <>
          <div className="table-toolbar">
            <SearchInput id="docs-search" value={query} onChange={setQuery} placeholder="Search documents..." />
            <span className="muted">{filtered.length} documents</span>
          </div>
          <div className="table-scroll" role="region" aria-label="Project documents" tabIndex={0}>
            <table className="data-table">
                            <thead><tr><th>Document</th><th>Added by</th><th>Date added</th></tr></thead>
              <tbody>{filtered.map((item) => <tr key={item.id}>
                <td data-label="Document"><span className="doc-title">
                  <span className={`doc-icon${item.filename.toLowerCase().endsWith('.pdf') ? ' pdf' : ''}`}><FileText size={17} /></span>
                  <span className="doc-name">
                    <button type="button" className="document-link" aria-label={`Open ${item.filename}`} onClick={() => setPreviewing(item)}>{item.filename}</button>
                    <small>{fileSize(item.sizeBytes)}</small>
                  </span>
                </span></td>
                <td data-label="Added by">{item.uploader?.name ?? 'Unknown'}</td>
                <td data-label="Date added" className="numeric-date">{date.format(new Date(item.createdAt))}</td>
              </tr>)}</tbody>
            </table>
            {!filtered.length && <p className="empty-state roomy">{query ? 'No matching documents.' : 'No documents in this project yet.'}</p>}
          </div>
        </>}
      </section>
      {adding && project && <AddDocumentationModal project={project} onClose={() => setAdding(false)} onAdd={library.uploaded} />}
      {previewing && project && <DocumentPreviewModal item={previewing} project={project} onClose={() => setPreviewing(null)} />}
    </div>
  )
}
