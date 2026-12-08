/**
 * Public contacts shown on the landing page. An empty value hides its button — fill these in before the page goes
 * live, nothing here is made up by the page.
 */
export const CONTACTS = {
  /** Digits with the country code, e.g. '380671234567'; shown formatted and used in `tel:`. */
  phone: '380675688658',
  /** Telegram username without `@`, or a full `https://t.me/...` link. */
  telegram: 'MarynaAP',
  email: 'marinaa.prikhodko@gmail.com',
}

/**
 * Who stands behind the service in the legal documents: the product of Knoways, whose rights holder is a sole
 * proprietor (ФОП) — the brand is not a legal entity, so the contract party is the ФОП.
 */
export const LEGAL = {
  brand: 'Knoways',
  site: 'knoways.net',
  owner: 'ФОП Павленко Світлана Сергіївна',
  ownerShort: 'ФОП Павленко\u00a0С.\u00a0С.',
  /** РНОКПП (individual tax number) of the ФОП. */
  taxId: '3154407742',
  place: 'м. Дніпро, Україна',
  /** Mailbox for legal and data requests; when empty the documents point at the demo form instead. */
  email: CONTACTS.email,
}

export const hasContacts = () => !!(CONTACTS.phone || CONTACTS.telegram || CONTACTS.email)

export const telegramHref = (v: string) => (v.startsWith('http') ? v : `https://t.me/${v.replace(/^@/, '')}`)

export const formatPhone = (digits: string) => {
  const m = /^(380)(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(digits)
  return m ? `+${m[1]} ${m[2]} ${m[3]} ${m[4]} ${m[5]}` : `+${digits}`
}
