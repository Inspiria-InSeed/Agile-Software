import { useCallback } from 'react'
import Modal from '../../components/common/Modal'
import RequestState from '../../components/common/RequestState'
import { useResource } from '../../components/common/useResource'
import { api } from '../../api/workspace'

export default function StoryDetailsModal({ projectId, storyId, subtitle, onClose }: { projectId: string; storyId: string; subtitle: string; onClose: () => void }) {
  const load = useCallback(() => api.story(projectId, storyId), [projectId, storyId])
  const story = useResource(load)
  return <Modal title={story.data?.title ?? 'User story'} subtitle={story.data ? `${story.data.key} · ${subtitle}` : subtitle} onClose={onClose} labelledBy="story-detail">
    <div className="modal-body"><RequestState {...story} retry={story.reload}/>{story.data && <><strong>User story</strong><p className="preserve-text">{story.data.description || 'No description provided.'}</p></>}
    <footer className="modal-footer"><button className="button button-secondary" onClick={onClose}>Close</button></footer></div>
  </Modal>
}
