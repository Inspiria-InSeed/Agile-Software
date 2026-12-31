// The API supplies planned calendar dates without a time zone.
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})

export function calendarDate(value?: string | null) {
  if (!value) return ''
  const date = new Date(value + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return ''
  return dateFormat.format(date)
}

export function sprintDates(start?: string | null, end?: string | null) {
  const from = calendarDate(start)
  const to = calendarDate(end)
  if (from && to) return from === to ? from : `${from} – ${to}`
  if (from) return `Starts ${from}`
  if (to) return `Ends ${to}`
  return 'Dates not set'
}
