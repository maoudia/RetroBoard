import { describe, expect, it } from 'vitest'
import { issueLink, keepLink, parseJiraInput, parseJiraSite, toJiraCsv, toJiraTable, type EstimatedStory } from '../src'

const stories: EstimatedStory[] = [
  { key: 'DEMO-1', title: 'Add a coffee card', estimate: '3' },
  { key: 'DEMO-2', title: 'Say "hello", then <b>go</b>', estimate: '½' },
  { key: 'DEMO-3', title: '=SUM(A1)', estimate: '13' },
  { key: 'DEMO-4', title: '-starts with a dash', estimate: '5' },
  { key: 'no key', title: 'Not an issue', estimate: '8' },
]

describe('Jira site and links', () => {
  it('keeps the origin of an https site and drops path, query and fragment', () => {
    expect(parseJiraSite(' https://demo.atlassian.net/jira/software/projects/DEMO/boards/7?x=1#y ')).toBe(
      'https://demo.atlassian.net',
    )
    expect(parseJiraSite('https://jira.example.org:8443/')).toBe('https://jira.example.org:8443')
  })

  it.each([
    'http://demo.atlassian.net',
    'javascript:alert(1)',
    'https://user:pw@demo.atlassian.net',
    'https://localhost',
    'demo.atlassian.net',
    '',
    'ftp://demo.atlassian.net',
  ])('refuses %s as a site', (input) => {
    expect(parseJiraSite(input)).toBeNull()
  })

  it('builds the link of an issue on the site and nothing else', () => {
    expect(issueLink('https://demo.atlassian.net', 'DEMO-12')).toBe('https://demo.atlassian.net/browse/DEMO-12')
    expect(issueLink('https://demo.atlassian.net/some/path', 'DEMO-12')).toBe(
      'https://demo.atlassian.net/browse/DEMO-12',
    )
    expect(issueLink('', 'DEMO-12')).toBeNull()
    expect(issueLink('http://demo.atlassian.net', 'DEMO-12')).toBeNull()
    expect(issueLink('https://demo.atlassian.net', 'demo-12')).toBeNull()
    expect(issueLink('https://demo.atlassian.net', '../../x')).toBeNull()
  })

  it('keeps a pasted link only on the host of the room, over https', () => {
    const site = 'https://demo.atlassian.net'
    expect(keepLink(site, 'https://demo.atlassian.net/browse/DEMO-1')).toBe('https://demo.atlassian.net/browse/DEMO-1')
    expect(keepLink(site, 'https://evil.example/browse/DEMO-1')).toBeNull()
    expect(keepLink(site, 'https://demo.atlassian.net.evil.example/browse/DEMO-1')).toBeNull()
    expect(keepLink(site, 'http://demo.atlassian.net/browse/DEMO-1')).toBeNull()
    expect(keepLink(site, 'javascript:alert(1)')).toBeNull()
    expect(keepLink(site, 'https://u:p@demo.atlassian.net/browse/DEMO-1')).toBeNull()
    expect(keepLink(site, 'not a url')).toBeNull()
    expect(keepLink('', 'https://demo.atlassian.net/browse/DEMO-1')).toBeNull()
    expect(keepLink('http://demo.atlassian.net', 'https://demo.atlassian.net/browse/DEMO-1')).toBeNull()
  })
})

describe('Copy for Jira', () => {
  it('writes the CSV keyed by issue key under the mapped field name and neutralises formulas', () => {
    expect(toJiraCsv(stories, 'Story Points')).toMatchInlineSnapshot(`
      ""Issue key","Summary","Story Points"
      "DEMO-1","Add a coffee card","3"
      "DEMO-2","Say ""hello"", then <b>go</b>","½"
      "DEMO-3","'=SUM(A1)","13"
      "DEMO-4","'-starts with a dash","5"
      "
    `)
  })

  it('skips a story without a valid key', () => {
    expect(toJiraCsv([{ key: 'x', title: 'a', estimate: '1' }], 'SP')).toBe('"Issue key","Summary","SP"\n')
  })

  it('writes the table as escaped HTML and as tab-separated text', () => {
    const { html, text } = toJiraTable(stories, 'Story Points')
    expect(html).toBe(
      '<table><tr><th>Issue key</th><th>Summary</th><th>Story Points</th></tr><tr><td>DEMO-1</td><td>Add a coffee card</td><td>3</td></tr><tr><td>DEMO-2</td><td>Say &quot;hello&quot;, then &lt;b&gt;go&lt;/b&gt;</td><td>½</td></tr><tr><td>DEMO-3</td><td>=SUM(A1)</td><td>13</td></tr><tr><td>DEMO-4</td><td>-starts with a dash</td><td>5</td></tr></table>',
    )
    expect(text).toBe(
      'Issue key\tSummary\tStory Points\nDEMO-1\tAdd a coffee card\t3\nDEMO-2\tSay "hello", then <b>go</b>\t½\nDEMO-3\t=SUM(A1)\t13\nDEMO-4\t-starts with a dash\t5\n',
    )
  })

  it('trims a title and folds each run of breaks into one space in the text', () => {
    expect(toJiraTable([{ key: 'DEMO-9', title: ' pad \n', estimate: '1' }], 'SP').text).toBe(
      'Issue key\tSummary\tSP\nDEMO-9\tpad\t1\n',
    )
    expect(toJiraTable([{ key: 'DEMO-9', title: 'a\n\r\tb', estimate: '1' }], 'SP').text).toBe(
      'Issue key\tSummary\tSP\nDEMO-9\ta b\t1\n',
    )
  })

  it('escapes ampersands and keeps a tab or line break in a title from breaking the row', () => {
    const { html, text } = toJiraTable([{ key: 'DEMO-9', title: 'a & b\tc\nd', estimate: '1' }], 'SP')
    expect(html).toContain('<td>a &amp; b\tc\nd</td>')
    expect(text).toBe('Issue key\tSummary\tSP\nDEMO-9\ta & b c d\t1\n')
  })

  it('re-imports through the parsers unchanged: the CSV, the table and the text', () => {
    const valid = stories.slice(0, 4)
    const expected = valid.map((s) => [s.key, s.title, s.estimate])
    const read = (r: ReturnType<typeof parseJiraInput>) => r.stories.map((s) => [s.key, s.title, s.estimate])
    const csv = parseJiraInput(toJiraCsv(valid, 'Story Points'), { estimateColumn: 'Story Points' })
    expect(csv.source).toBe('csv')
    expect(read(csv)).toEqual(expected)
    const { html, text } = toJiraTable(valid, 'Story Points')
    expect(read(parseJiraInput('', { html }))).toEqual(expected)
    expect(read(parseJiraInput(text))).toEqual(expected)
  })

  it('round-trips a custom field name that is not a known estimate name once it is mapped', () => {
    const csv = toJiraCsv([stories[0]!], 'Custom field (Effort)')
    expect(parseJiraInput(csv).stories[0]!.estimate).toBeNull()
    expect(parseJiraInput(csv, { estimateColumn: 'Custom field (Effort)' }).stories[0]!.estimate).toBe('3')
  })
})
