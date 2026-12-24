import { X } from 'lucide-react'
import './AddStoryModal.css'

type Props = {
  story: { key: string; title: string; text: string }
  onClose: () => void
}

export default function StoryDetailsModal({ story, onClose }: Props) {
  return (
    <div className="asm-overlay" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="asm-box" role="dialog" aria-modal="true" aria-labelledby="sdm-heading" style={{ paddingBottom: 22 }}>
        <button type="button" className="asm-x" aria-label="Close" onClick={onClose}>
          <X size={26} />
        </button>
        <h2 id="sdm-heading" style={{ paddingRight: 40 }}>{story.title}</h2>
        <p>{story.key} · Agile Software</p>

        <p style={{ margin: '12px 0 0', fontSize: 20, fontWeight: 700 }}>User story</p>
        <p style={{ margin: 0, fontSize: 20, lineHeight: 1.3, overflowWrap: 'anywhere' }}>
          {story.text || 'No description added.'}
        </p>

        <div className="asm-actions" style={{ border: 0, marginTop: 18, paddingTop: 0 }}>
          <button type="button" className="asm-btn" style={{ minWidth: 108 }} autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
