// The four values collected by the contact form.
export type ContactMessage = {
  name: string
  email: string
  subject: string
  message: string
}

// Build a URL for a Gmail draft. This does not send email, store data, or call the backend.
export function buildGmailComposeUrl(recipient: string, values: ContactMessage) {
  // Combine the message and sender details into a single email body. The newline escapes create blank lines in the draft.
  const body = `${values.message.trim()}\n\nName: ${values.name.trim()}\nEmail: ${values.email.trim()}`
  // URLSearchParams safely encodes characters such as spaces, ampersands, and newlines for the URL.
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: recipient,
    su: values.subject.trim(),
    body,
  })
  return `https://mail.google.com/mail/?${params.toString()}`
}
