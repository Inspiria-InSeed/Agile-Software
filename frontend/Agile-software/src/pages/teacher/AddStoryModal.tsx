import { useState } from 'react'
import { X } from 'lucide-react'
import './AddStoryModal.css'

type Props = {
  onClose: () => void
  onAdd: (title: string, story: string) => void
}

export default function AddStoryModal({ onClose, onAdd }: Props) {
  const [title, setTitle] = useState('')
  const [story, setStory] = useState('')

  return (
    <div className="asm-overlay" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <form
        className="asm-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="asm-heading"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          onAdd(title.trim(), story.trim())
          onClose()
        }}
      >
        <button type="button" className="asm-x" aria-label="Close" onClick={onClose}>
          <X size={26} />
        </button>
        <h2 id="asm-heading">Add user story</h2>
        <p>Agile Software (AS)</p>

        <label htmlFor="asm-title">Story title <span>*</span></label>
        <input
          id="asm-title"
          autoFocus
          required
          placeholder="e.g. Create and manage projects"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />

        <label htmlFor="asm-story">User story</label>
        <textarea
          id="asm-story"
          rows={3}
          placeholder="As a [user], I want to [action], so that [benefit]."
          value={story}
          onChange={(e) => setStory(e.target.value)}
        />

        <div className="asm-actions">
          <button type="button" className="asm-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="asm-btn asm-primary">Add story</button>
        </div>
      </form>
    </div>
  )
}
