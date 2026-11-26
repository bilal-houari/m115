import { useEffect, useState, type FormEvent } from 'react'
import {
  createWalletClient,
  custom,
  type Address,
  type EIP1193Provider,
} from 'viem'
import {
  ISSUE_TYPES,
  PRIORITIES,
  STATUSES,
  STATUS_LABELS,
  TEAMS,
  TYPE_LABELS,
  priorityIndex,
  readIssues,
  statusIndex,
  typeIndex,
  type ImportRow,
  type IssueType,
  type Priority,
  type Status,
} from './issues'
import {
  abi,
  anvil,
  configured,
  contractAddress,
  publicClient,
  type ChainHistory,
  type ChainIssue,
} from './contract'
import './App.css'

type WalletInfo = { uuid: string; name: string; icon: string }
type WalletDetail = { info: WalletInfo; provider: EIP1193Provider }
type Connection = { name: string; provider: EIP1193Provider; account: Address }
type Issue = ChainIssue & { typeName: IssueType; statusName: Status; priorityName: Priority }
type HistoryEntry = ChainHistory & { statusName: Status }

declare global { interface Window { ethereum?: EIP1193Provider } }

const today = () => new Date().toISOString().slice(0, 10)

const emptyForm = {
  issueId: '',
  issueType: 'StreetLight' as IssueType,
  location: '',
  description: '',
  priority: 'Medium' as Priority,
  reportDate: today(),
  reportedBy: '',
}

const errorMessage = (error: unknown) => {
  const value = error as { shortMessage?: string; message?: string }
  return value.shortMessage || value.message || 'Unknown error'
}

const shortAddress = (value: string) =>
  /^0x[a-fA-F0-9]{40}$/.test(value) ? `${value.slice(0, 6)}…${value.slice(-4)}` : value

const formatTimestamp = (value: bigint) => new Date(Number(value) * 1000).toLocaleString()

const mapIssue = (issue: ChainIssue): Issue => ({
  ...issue,
  typeName: ISSUE_TYPES[issue.issueType] ?? 'Other',
  statusName: STATUSES[issue.status] ?? 'Reported',
  priorityName: PRIORITIES[issue.priority] ?? 'Medium',
})

const mapHistory = (entry: ChainHistory): HistoryEntry => ({
  ...entry,
  statusName: STATUSES[entry.status] ?? 'Reported',
})

export default function App() {
  const [wallets, setWallets] = useState<WalletDetail[]>([])
  const [connection, setConnection] = useState<Connection>()
  const [owner, setOwner] = useState<Address>()
  const [issues, setIssues] = useState<Issue[]>([])
  const [histories, setHistories] = useState<Record<string, HistoryEntry[]>>({})
  const [form, setForm] = useState(emptyForm)
  const [rows, setRows] = useState<ImportRow[]>([])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const isOwner = !!connection && !!owner && connection.account.toLowerCase() === owner.toLowerCase()
  const open = issues.filter((issue) => issue.statusName !== 'Resolved' && issue.statusName !== 'Closed').length
  const filtered = issues.filter((issue) => {
    const text = `${issue.issueId} ${issue.location} ${issue.description} ${issue.assignedTo}`.toLowerCase()
    return text.includes(query.trim().toLowerCase())
  })

  function announceWallets() {
    function announce(event: Event) {
      const detail = (event as CustomEvent<WalletDetail>).detail
      if (detail?.info?.uuid && detail.provider) {
        setWallets((current) => current.some((item) => item.info.uuid === detail.info.uuid) ? current : [...current, detail])
      }
    }
    window.addEventListener('eip6963:announceProvider', announce)
    window.dispatchEvent(new Event('eip6963:requestProvider'))
    const timer = window.setTimeout(() => {
      setWallets((current) => current.length || !window.ethereum ? current : [{
        info: { uuid: 'injected', name: 'Browser wallet', icon: '' }, provider: window.ethereum!,
      }])
    }, 500)
    return () => { window.removeEventListener('eip6963:announceProvider', announce); window.clearTimeout(timer) }
  }

  async function loadIssues() {
    if (!configured) return
    try {
      const [registryOwner, rawIssues] = await Promise.all([
        publicClient.readContract({ address: contractAddress!, abi, functionName: 'owner' }) as Promise<Address>,
        publicClient.readContract({ address: contractAddress!, abi, functionName: 'getIssues' }) as Promise<readonly ChainIssue[]>,
      ])
      const mapped = rawIssues.map(mapIssue).reverse()
      setOwner(registryOwner)
      setIssues(mapped)
      const entries = await Promise.all(mapped.map(async (issue) => {
        const rawHistory = await publicClient.readContract({
          address: contractAddress!, abi, functionName: 'getHistory', args: [issue.id],
        }) as readonly ChainHistory[]
        return [String(issue.id), rawHistory.map(mapHistory)] as const
      }))
      setHistories(Object.fromEntries(entries))
    } catch (error) {
      setStatus(`Could not connect to the registry: ${errorMessage(error)}`)
    }
  }

  useEffect(announceWallets, [])
  // Load the external contract state once when the page opens.
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => { void loadIssues() }, [])

  async function connect(wallet: WalletDetail) {
    try {
      const client = createWalletClient({ chain: anvil, transport: custom(wallet.provider) })
      const [account] = await client.requestAddresses()
      if (await client.getChainId() !== anvil.id) {
        try { await client.switchChain({ id: anvil.id }) }
        catch { setStatus('Add and select the Anvil Local network (RPC http://127.0.0.1:8545, chain ID 31337).'); return }
      }
      setConnection({ name: wallet.info.name, provider: wallet.provider, account })
      setStatus(`Connected with ${wallet.info.name}.`)
    } catch (error) {
      setStatus(`Connection failed: ${errorMessage(error)}`)
    }
  }

  async function send(functionName: string, args: readonly unknown[], success: string) {
    if (!connection || !configured) {
      setStatus('Connect your wallet first.')
      return false
    }
    setBusy(true)
    try {
      const wallet = createWalletClient({ account: connection.account, chain: anvil, transport: custom(connection.provider) })
      setStatus('Confirm the transaction in your wallet…')
      const hash = await wallet.writeContract({
        address: contractAddress!, abi, functionName, args,
      } as never)
      setStatus('Waiting for transaction confirmation…')
      await publicClient.waitForTransactionReceipt({ hash })
      await loadIssues()
      setStatus(`${success} Tx: ${hash}`)
      return true
    } catch (error) {
      setStatus(`Transaction failed: ${errorMessage(error)}`)
      return false
    } finally {
      setBusy(false)
    }
  }

  function nextCode(used: Set<string>, cursor: number) {
    let code: string
    do {
      code = `CITY-${new Date().getFullYear()}-${String(cursor++).padStart(3, '0')}`
    } while (used.has(code))
    used.add(code)
    return code
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!connection) {
      setStatus('Connect your wallet before reporting an issue.')
      return
    }
    const used = new Set(issues.map((issue) => issue.issueId))
    const code = form.issueId.trim() || nextCode(used, issues.length + 1)
    if (used.has(code) && form.issueId.trim()) {
      setStatus(`Issue ID ${code} is already registered.`)
      return
    }
    const reporter = form.reportedBy.trim() || `Citizen ${shortAddress(connection.account)}`
    const ok = await send('createIssue', [
      code, typeIndex(form.issueType), form.location.trim(), form.description.trim(),
      form.reportDate, priorityIndex(form.priority), reporter,
    ], `Reported ${code}.`)
    if (ok) setForm({ ...emptyForm, reportDate: form.reportDate, issueType: form.issueType })
  }

  async function readFile(file?: File) {
    if (!file) return
    try {
      const parsed = await readIssues(file)
      setRows(parsed)
      setStatus(`Loaded ${parsed.length} row(s), ${parsed.filter((row) => !row.error).length} valid.`)
    } catch (error) {
      setRows([])
      setStatus(`Could not read the file: ${errorMessage(error)}`)
    }
  }

  async function registerImported() {
    const selected = rows.filter((row) => row.selected && !row.error)
    if (!selected.length) {
      setStatus('Select at least one valid report.')
      return
    }
    if (!isOwner && selected.some((row) => row.status !== 'Reported' || row.assignedTo)) {
      setStatus('Only the municipality wallet can import a preset team or status.')
      return
    }

    const used = new Set(issues.map((issue) => issue.issueId))
    let cursor = issues.length + 1
    const payload = []
    for (const [index, row] of selected.entries()) {
      let code = row.issueId.trim()
      if (code) {
        if (used.has(code)) {
          setStatus(`Issue ID ${code} is already registered.`)
          return
        }
        used.add(code)
      } else {
        code = nextCode(used, cursor++)
      }
      payload.push({
        issueId: code,
        issueType: typeIndex(row.issueType),
        location: row.location,
        description: row.description,
        reportDate: row.reportDate,
        priority: priorityIndex(row.priority),
        reportedBy: row.reportedBy || `Citizen${String(index + 1).padStart(2, '0')}`,
        assignedTo: row.assignedTo,
        status: statusIndex(row.status),
      })
    }

    const ok = await send('createIssues', [payload], `Registered ${payload.length} report(s).`)
    if (ok) setRows([])
  }

  async function saveUpdate(issue: Issue, team: string, nextStatus: Status, comment: string) {
    if (!isOwner) {
      setStatus('Only the municipality wallet can update reports.')
      return
    }
    if (statusIndex(nextStatus) < issue.status) {
      setStatus('The status cannot go backwards.')
      return
    }
    if (nextStatus !== 'Reported' && !team) {
      setStatus('Select an intervention team first.')
      return
    }
    if (team === issue.assignedTo && nextStatus === issue.statusName && !comment.trim()) {
      setStatus('Nothing to update.')
      return
    }
    await send('updateIssue', [issue.id, team, statusIndex(nextStatus), comment.trim()], `${issue.issueId} updated.`)
  }

  return (
    <div className="app-shell">
      <header>
        <h1>Urban Issue Registry</h1>
        <p className="subtitle">Report and follow urban issues from declaration to resolution.</p>
      </header>

      <section className="toolbar">
        {connection ? <>
          <span className="badge">{isOwner ? 'Municipality' : `Connected · ${connection.name}`}</span>
          <code className="account">{shortAddress(connection.account)}</code>
          <button className="button" onClick={() => { setConnection(undefined); setStatus('Disconnected.') }}>Disconnect</button>
        </> : wallets.length ? <>
          <span className="label">Connect wallet:</span>
          {wallets.map((wallet) => <button className="button wallet" key={wallet.info.uuid} onClick={() => void connect(wallet)}>
            {wallet.info.icon && <img src={wallet.info.icon} alt="" width="16" height="16" />}{wallet.info.name}
          </button>)}
        </> : <span className="label">No wallet detected.</span>}
        <button className="button" onClick={() => void loadIssues()}>Refresh</button>
      </section>
      {!configured && <p className="hint">Set <code>VITE_CONTRACT_ADDRESS</code> in <code>.env.local</code> after deploying the registry.</p>}

      <section className="stats">
        <strong>{issues.length}</strong><span>report{issues.length === 1 ? '' : 's'}</span>
        <strong>{open}</strong><span>open</span>
        <span className="network">Anvil · 31337</span>
      </section>

      <section className="section">
        <h2>Report an issue</h2>
        <form className="form-grid" onSubmit={(event) => void submit(event)}>
          <label>
            Issue ID
            <input value={form.issueId} onChange={(event) => setForm({ ...form, issueId: event.target.value })} placeholder="CITY-2026-001" />
          </label>
          <label>
            Reported by
            <input value={form.reportedBy} onChange={(event) => setForm({ ...form, reportedBy: event.target.value })} placeholder="Citizen01" />
          </label>
          <label>
            Issue type
            <select value={form.issueType} onChange={(event) => setForm({ ...form, issueType: event.target.value as IssueType })}>
              {ISSUE_TYPES.map((type) => <option key={type} value={type}>{TYPE_LABELS[type]}</option>)}
            </select>
          </label>
          <label>
            Priority
            <select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value as Priority })}>
              {PRIORITIES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
            </select>
          </label>
          <label className="wide">
            Location
            <input required value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="Street and district" />
          </label>
          <label className="wide">
            Description
            <textarea required rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What is the problem?" />
          </label>
          <label>
            Report date
            <input required type="date" value={form.reportDate} onChange={(event) => setForm({ ...form, reportDate: event.target.value })} />
          </label>
          <button className="button primary" disabled={busy || !configured || !connection}>{busy ? 'Please wait…' : 'Submit report'}</button>
        </form>

        <details>
          <summary>Import from Excel or CSV</summary>
          <p className="hint">
            Required columns: issueType, location, description, reportDate, priority.
            issueId, reportedBy, assignedTo and status are optional. Only the municipality
            wallet can preset a team or a status.
          </p>
          <input className="file-input" type="file" accept=".xlsx,.csv" onChange={(event) => void readFile(event.target.files?.[0])} />
          {rows.length > 0 && <>
            <div className="preview-head">
              <span>{rows.filter((row) => row.selected).length} of {rows.length} row(s) selected</span>
              <button className="text-button" type="button" onClick={() => setRows((current) => {
                const selectable = current.filter((row) => !row.error)
                const allSelected = selectable.length > 0 && selectable.every((row) => row.selected)
                return current.map((row) => row.error ? row : { ...row, selected: !allSelected })
              })}>
                Select all / none
              </button>
            </div>
            <div className="table-wrap"><table>
              <thead><tr><th></th><th>ID</th><th>Type</th><th>Location</th><th>Date</th><th>Status</th></tr></thead>
              <tbody>{rows.map((row, index) => (
                <tr key={`${row.issueId}-${index}`} className={row.error ? 'invalid' : ''}>
                  <td><input aria-label={`Select ${row.issueId || `row ${index + 1}`}`} type="checkbox" disabled={!!row.error} checked={row.selected} onChange={() => setRows((current) => current.map((item, i) => i === index ? { ...item, selected: !item.selected } : item))} /></td>
                  <td>{row.issueId || 'auto'}</td>
                  <td>{TYPE_LABELS[row.issueType]}<small>{row.priority}</small></td>
                  <td>{row.location || '—'}{row.error && <small className="error">{row.error}</small>}</td>
                  <td>{row.reportDate || '—'}</td>
                  <td>{STATUS_LABELS[row.status]}<small>{row.assignedTo || 'No team'}</small></td>
                </tr>
              ))}</tbody>
            </table></div>
            <button className="button primary" type="button" disabled={busy || !configured || !connection || !rows.some((row) => row.selected && !row.error)} onClick={() => void registerImported()}>
              {busy ? 'Please wait…' : 'Register selected on chain'}
            </button>
          </>}
        </details>
      </section>

      <section className="section">
        <h2>Reports <span className="count">{issues.length}</span></h2>
        <input className="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by ID, location, team or description" aria-label="Search reports" />
        {filtered.length === 0 ? <p className="hint">{issues.length ? 'No report matches this search.' : 'No reports yet. Submit one or import the Excel file.'}</p> : null}
        {filtered.map((issue) => (
          <IssueCard
            key={`${issue.issueId}-${issue.updatedAt}-${issue.statusName}-${issue.assignedTo}`}
            issue={issue}
            history={histories[String(issue.id)] ?? []}
            isOwner={isOwner}
            busy={busy}
            onSave={saveUpdate}
          />
        ))}
      </section>

      <p className="status" role="status">{status || '\u00a0'}</p>
    </div>
  )
}

function IssueCard({ issue, history, isOwner, busy, onSave }: {
  issue: Issue
  history: HistoryEntry[]
  isOwner: boolean
  busy: boolean
  onSave: (issue: Issue, team: string, status: Status, comment: string) => Promise<void>
}) {
  const teams = issue.assignedTo && !TEAMS.includes(issue.assignedTo) ? [issue.assignedTo, ...TEAMS] : TEAMS
  const closed = issue.statusName === 'Closed'
  const availableStatuses = STATUSES.slice(issue.status)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void onSave(issue, String(data.get('team') ?? ''), data.get('status') as Status, String(data.get('comment') ?? ''))
  }

  return (
    <details className="issue">
      <summary>
        <span className="issue-id">{issue.issueId}</span>
        <span className={`pill ${issue.statusName.toLowerCase()}`}>{STATUS_LABELS[issue.statusName]}</span>
        <span className="issue-location">{issue.location}</span>
        <span className={`priority ${issue.priorityName.toLowerCase()}`}>{issue.priorityName}</span>
      </summary>
      <p className="issue-description">{issue.description}</p>
      <dl>
        <dt>Type</dt><dd>{TYPE_LABELS[issue.typeName]}</dd>
        <dt>Reported</dt><dd>{issue.reportDate} by {issue.reportedBy || shortAddress(issue.reporter)} <small>{shortAddress(issue.reporter)}</small></dd>
        <dt>Team</dt><dd>{issue.assignedTo || '—'}</dd>
      </dl>

      {closed
        ? <p className="hint">This issue is closed and can no longer be updated.</p>
        : isOwner ? <form className="manage-form" onSubmit={save}>
          <select name="team" defaultValue={issue.assignedTo} aria-label={`Team for ${issue.issueId}`}>
            <option value="">Unassigned</option>
            {teams.map((team) => <option key={team} value={team}>{team}</option>)}
          </select>
          <select name="status" defaultValue={issue.statusName} aria-label={`Status for ${issue.issueId}`}>
            {availableStatuses.map((value) => <option key={value} value={value}>{STATUS_LABELS[value]}</option>)}
          </select>
          <input name="comment" placeholder="Intervention comment (optional)" aria-label={`Comment for ${issue.issueId}`} />
          <button className="button primary" disabled={busy}>{busy ? 'Please wait…' : 'Save update'}</button>
        </form>
        : <p className="hint">Only the municipality wallet can assign a team or change the status.</p>}

      <details className="history">
        <summary>History ({history.length})</summary>
        <ol className="timeline">
          {history.map((item, index) => {
            const previous = history[index - 1]
            const parts: string[] = []
            if (index === 0) parts.push('Issue created')
            if (previous && item.statusName !== previous.statusName) parts.push(`Status: ${STATUS_LABELS[item.statusName]}`)
            if (previous && item.assignedTo !== previous.assignedTo && item.assignedTo) parts.push(`Assigned to ${item.assignedTo}`)
            if (item.comment) parts.push(item.comment)
            return (
              <li key={`${item.timestamp}-${index}`}>
                <div className="timeline-head">
                  <span>{parts.join(' · ') || 'Update'}</span>
                  <time dateTime={new Date(Number(item.timestamp) * 1000).toISOString()}>{formatTimestamp(item.timestamp)}</time>
                </div>
                <span className="timeline-meta">{shortAddress(item.actor)}</span>
              </li>
            )
          })}
        </ol>
      </details>
    </details>
  )
}
