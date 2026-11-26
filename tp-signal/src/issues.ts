import { readSheet } from 'read-excel-file/browser'

export const STATUSES = ['Reported', 'Assigned', 'InProgress', 'Resolved', 'Closed'] as const
export type Status = (typeof STATUSES)[number]

export const ISSUE_TYPES = ['StreetLight', 'Road', 'Water', 'Waste', 'Other'] as const
export type IssueType = (typeof ISSUE_TYPES)[number]

export const PRIORITIES = ['Low', 'Medium', 'High'] as const
export type Priority = (typeof PRIORITIES)[number]

export const STATUS_LABELS: Record<Status, string> = {
  Reported: 'Reported',
  Assigned: 'Assigned',
  InProgress: 'In progress',
  Resolved: 'Resolved',
  Closed: 'Closed',
}

export const TYPE_LABELS: Record<IssueType, string> = {
  StreetLight: 'Street light',
  Road: 'Road',
  Water: 'Water',
  Waste: 'Waste',
  Other: 'Other',
}

export const TEAMS = ['UrbanTeam01', 'SanitationTeam', 'RoadWorksTeam', 'WaterTeam']

export const statusIndex = (status: Status) => STATUSES.indexOf(status)
export const typeIndex = (type: IssueType) => ISSUE_TYPES.indexOf(type)
export const priorityIndex = (priority: Priority) => PRIORITIES.indexOf(priority)

export type ImportRow = {
  issueId: string
  issueType: IssueType
  location: string
  description: string
  reportDate: string
  priority: Priority
  reportedBy: string
  assignedTo: string
  status: Status
  selected: boolean
  error?: string
}

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z]/g, '')
const cellValue = (cell: unknown) =>
  cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? '').trim()

/** Small CSV reader that also handles quoted cells and commas inside a value. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"'
        index += 1
      } else if (char === '"') {
        quoted = false
      } else {
        cell += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === ',') {
      row.push(cell)
      cell = ''
    } else if (char === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (char !== '\r') {
      cell += char
    }
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((cells) => cells.some((value) => value.trim()))
}

export async function readIssues(file: File): Promise<ImportRow[]> {
  const matrix: unknown[][] = file.name.toLowerCase().endsWith('.csv')
    ? parseCsv(await file.text())
    : await readSheet(file)
  if (!matrix.length) throw new Error('The file has no rows.')

  const headers = matrix[0].map((cell) => normalize(String(cell ?? '')))
  if (!headers.includes('location')) throw new Error('The first row must contain the column names.')

  const rows = matrix
    .slice(1)
    .filter((cells) => cells.some((cell) => cellValue(cell)))
    .map((cells, index) => {
      const data: Record<string, string> = Object.fromEntries(
        headers.map((key, column) => [key, cellValue(cells[column])]),
      )
      const issueType = ISSUE_TYPES.find((value) => normalize(value) === normalize(data.issuetype ?? ''))
      const priority = PRIORITIES.find((value) => normalize(value) === normalize(data.priority ?? ''))
      const statusValue = data.status ?? ''
      const status = STATUSES.find((value) => normalize(value) === normalize(statusValue))
        ?? (statusValue ? undefined : 'Reported')
      const reportDate = data.reportdate ?? ''
      const assignedTo = data.assignedto ?? ''
      const problem = !issueType ? 'unknown issue type'
        : !priority ? 'priority must be Low, Medium or High'
          : !status ? 'status must be Reported, Assigned, InProgress, Resolved or Closed'
            : !data.location ? 'missing location'
              : !data.description ? 'missing description'
                : !/^\d{4}-\d{2}-\d{2}$/.test(reportDate) ? 'report date must be YYYY-MM-DD'
                  : status !== 'Reported' && !assignedTo ? 'assigned status requires a team'
                    : ''

      return {
        issueId: data.issueid ?? '',
        issueType: issueType ?? 'Other',
        location: data.location ?? '',
        description: data.description ?? '',
        reportDate,
        priority: priority ?? 'Medium',
        reportedBy: data.reportedby ?? '',
        assignedTo,
        status: status ?? 'Reported',
        selected: !problem,
        error: problem ? `Row ${index + 2}: ${problem}.` : undefined,
      } satisfies ImportRow
    })

  const counts = new Map<string, number>()
  for (const row of rows) {
    const code = row.issueId.trim()
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1)
  }
  for (const row of rows) {
    if ((counts.get(row.issueId.trim()) ?? 0) > 1) {
      row.error = `${row.error ? `${row.error} ` : ''}Duplicate issue ID ${row.issueId}.`
      row.selected = false
    }
  }

  return rows
}
