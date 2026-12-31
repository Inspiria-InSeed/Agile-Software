import { label } from '../../api/workspace'
import './PriorityCell.css'

export default function PriorityCell({ priority }: { priority?: string }) {
  return (
    <td data-label="Priority">
      <span className="task-priority" data-priority={priority}>
        {priority ? label(priority) : '—'}
      </span>
    </td>
  )
}
