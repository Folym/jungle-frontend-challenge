const fields = [
  'displayName', 'network', 'profileName', 'address', 'secondaryAddress', 'walletType',
  'referralCode', 'email', 'ens', 'notes', 'walletSlot',
] as const

type PaymentDraft = Partial<Record<typeof fields[number], string>>

interface DraftSnapshot {
  values: PaymentDraft
  logoutVersion: string | null
}

const logoutPrefix = 'kurio-payment-draft-logout:'

function draftKey(userId: string) {
  return `kurio-payment-draft:${userId}`
}

function logoutKey(userId: string) {
  return logoutPrefix + userId
}

export function readPaymentDraft(userId: string): DraftSnapshot {
  const logoutVersion = localStorage.getItem(logoutKey(userId))
  const empty = { values: {}, logoutVersion }
  const key = draftKey(userId)
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return empty
    const data = JSON.parse(raw)
    if ((data?.logoutVersion ?? null) !== logoutVersion) {
      sessionStorage.removeItem(key)
      return empty
    }
    const values = data?.values ?? data
    return {
      logoutVersion,
      values: Object.fromEntries(fields.flatMap((field) =>
        typeof values?.[field] === 'string' ? [[field, values[field]]] : [])),
    }
  } catch {
    return empty
  }
}

export function savePaymentDraft(userId: string, logoutVersion: string | null, form: HTMLFormElement) {
  if (localStorage.getItem(logoutKey(userId)) !== logoutVersion) return
  const data = new FormData(form)
  const values = Object.fromEntries(fields.flatMap((field) => {
    const value = data.get(field)
    return typeof value === 'string' ? [[field, value]] : []
  }))
  sessionStorage.setItem(draftKey(userId), JSON.stringify({ values, logoutVersion }))
}

export function clearPaymentDraft(userId: string) {
  localStorage.setItem(logoutKey(userId), crypto.randomUUID())
  sessionStorage.removeItem(draftKey(userId))
}

window.addEventListener('storage', (event) => {
  if (event.storageArea === localStorage && event.key?.startsWith(logoutPrefix)) {
    readPaymentDraft(event.key.slice(logoutPrefix.length))
  }
})
