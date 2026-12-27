// Standardized controlled search field shared by table and member lists.
import { Search } from 'lucide-react'

interface Props {
  value: string
  onChange: (value: string) => void
  placeholder: string
  id: string
}

export default function SearchInput({ value, onChange, placeholder, id }: Props) {
  return (
    <label className="search-field" htmlFor={id}>
      <Search size={17} aria-hidden="true" />
      <input id={id} type="search" aria-label={placeholder} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </label>
  )
}
