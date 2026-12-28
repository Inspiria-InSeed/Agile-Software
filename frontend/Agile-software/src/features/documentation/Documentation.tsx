import { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Plus, Upload, X } from 'lucide-react'
import { addDocumentation, getDocuments } from '../../api/docsApi'
import { getWorkspaceContext } from '../../api/workspaceApi'
import Modal from '../../components/common/Modal'
import SearchInput from '../../components/common/SearchInput'
import SectionErrorBoundary from '../../components/common/SectionErrorBoundary'
import type { Documentation as DocumentationRecord, ProjectMetadata } from '../../types'

// Shows searchable document rows and opens the selected document's details.
function DocsTable({ documents, onOpen }: { documents: DocumentationRecord[]; onOpen: (document: DocumentationRecord) => void }) {
  return (
    <SectionErrorBoundary section="Documentation table">
      <div className="table-scroll" role="region" aria-label="Project documents" tabIndex={0}>
        <table className="data-table">
          <thead><tr><th>Document</th><th>Added by</th><th>Date added</th></tr></thead>
          <tbody>{documents.map((document) => <tr key={document.id}>
            <td><span className="doc-title"><span className="doc-icon"><FileText size={17} /></span><button type="button" className="document-link" aria-label={`Open ${document.title}`} onClick={() => onOpen(document)}>{document.title}</button></span></td>
            <td>{document.addedBy}</td>
            <td className="numeric-date">{document.uploadedAt}</td>
          </tr>)}</tbody>
        </table>
        {!documents.length && <p className="empty-state roomy">No documents found. Add the first project document.</p>}
      </div>
    </SectionErrorBoundary>
  )
}

// Displays stored document metadata until backend preview and download support is connected.
function DocumentPreviewModal({ document, project, onClose }: { document: DocumentationRecord; project: ProjectMetadata; onClose: () => void }) {
  return (
    <SectionErrorBoundary section="Document preview dialog">
      <Modal title={document.title} subtitle={`${project.title} (${project.code})`} onClose={onClose} labelledBy="docs-preview-document-title">
        <div className="modal-body">
          <div className="document-preview-icon"><FileText size={24} /></div>
          <div className="document-preview-details"><span><strong>Added by</strong>{document.addedBy}</span><span><strong>Date added</strong>{document.uploadedAt}</span><span><strong>File</strong>{document.files.join(', ')}</span></div>
          <p className="muted">Preview and download will be available when document storage is connected.</p>
          <footer className="modal-footer"><button type="button" className="button button-primary" onClick={onClose}>Close</button></footer>
        </div>
      </Modal>
    </SectionErrorBoundary>
  )
}

// Formats browser-reported upload bytes for the queued-file list.
function fileSize(size: number) {
  return size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`
}

// Queues local file selections, then adds the submitted files to the mock documentation list.
function AddDocumentationModal({ project, onClose, onAdd }: { project: ProjectMetadata; onClose: () => void; onAdd: (documents: DocumentationRecord[]) => void }) {
  const [files, setFiles] = useState<File[]>([])
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function queueFiles(fileList: FileList | null) {
    if (!fileList) return
    setFiles((current) => {
      const byName = new Map(current.map((file) => [file.name, file]))
      Array.from(fileList).forEach((file) => byName.set(file.name, file))
      return Array.from(byName.values())
    })
  }

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const results = await Promise.all(files.map((file) => addDocumentation(file.name, [file.name], project.id)))
      const failed = results.find((result) => result.error || !result.data)
      const uploaded = results.flatMap((result) => result.data ? [result.data] : [])
      if (uploaded.length) onAdd(uploaded)
      if (failed) setError(failed.error ?? 'Some files could not be uploaded.')
      else onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionErrorBoundary section="Add documentation dialog">
      <Modal title="Add documentation" subtitle={`${project.title} (${project.code})`} onClose={onClose} labelledBy="docs-add-document-title">
        <div className="modal-body">
          <div className={`upload-dropzone${dragging ? ' dragging' : ''}`} onDragOver={(event) => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); queueFiles(event.dataTransfer.files) }}>
            <span className="upload-icon"><Upload size={19} /></span>
            <strong>Drag and drop files here</strong>
            <button type="button" className="inline-button browse-files" onClick={() => inputRef.current?.click()}>Browse files</button>
            <small>PDF, DOCX, and other project reference files</small>
            <input ref={inputRef} className="visually-hidden" type="file" multiple aria-label="Browse files to upload" onChange={(event) => queueFiles(event.target.files)} />
          </div>
          {files.length > 0 && <div className="queued-files" aria-label="Files to upload">{files.map((file) => <div className="queued-file" key={`${file.name}-${file.size}`}><span className="doc-icon"><FileText size={16} /></span><span><strong>{file.name}</strong><small>{fileSize(file.size)}</small></span><button type="button" className="icon-button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((item) => item !== file))}><X size={16} /></button></div>)}</div>}
          {error && <p className="inline-error" role="alert">{error}</p>}
          <footer className="modal-footer">
            <button type="button" className="button button-secondary" onClick={onClose}>Cancel</button>
            <button type="button" className="button button-primary" disabled={!files.length || busy} onClick={() => void submit()}><Upload size={15} />Upload files</button>
          </footer>
        </div>
      </Modal>
    </SectionErrorBoundary>
  )
}

// Loads the project document list and manages table search, preview, and upload state.
export default function Documentation() {
  const [documents, setDocuments] = useState<DocumentationRecord[]>([])
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [previewing, setPreviewing] = useState<DocumentationRecord | null>(null)
  const [project, setProject] = useState<ProjectMetadata | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void Promise.all([getDocuments(), getWorkspaceContext()]).then(([result, workspaceResult]) => {
      if (!active) return
      setLoading(false)
      if (result.error || workspaceResult.error) setError(result.error ?? workspaceResult.error ?? 'Unable to load documentation.')
      else {
        setDocuments(result.data ?? [])
        setProject(workspaceResult.data?.project ?? null)
      }
    })
    return () => { active = false }
  }, [])
  const filtered = useMemo(() => documents.filter((document) =>
    `${document.title} ${document.addedBy}`.toLowerCase().includes(query.trim().toLowerCase())), [documents, query])
  return (
    <div className="feature-page">
      <div className="page-heading"><div><h1>Documentation</h1></div><button type="button" className="button button-primary" onClick={() => setAdding(true)}><Plus size={17} />Add documentation</button></div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <section className="panel-card">
        <div className="table-toolbar"><SearchInput id="docs-search" value={query} onChange={setQuery} placeholder="Search documents..." /><span className="muted">{filtered.length} documents</span></div>
        {loading ? <p className="empty-state" role="status">Loading documents...</p> : <DocsTable documents={filtered} onOpen={setPreviewing} />}
      </section>
      {adding && project && <AddDocumentationModal project={project} onClose={() => setAdding(false)} onAdd={(added) => setDocuments((current) => [...added, ...current])} />}
      {previewing && project && <DocumentPreviewModal document={previewing} project={project} onClose={() => setPreviewing(null)} />}
    </div>
  )
}
