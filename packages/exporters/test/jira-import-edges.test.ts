import { describe, expect, it } from 'vitest'
import {
  cleanCell,
  decodeUtf8,
  detectDelimiter,
  ESTIMATE_MAX,
  IMPORT_MAX_CELL,
  IMPORT_MAX_ROWS,
  normalizeEstimate,
  parseDelimited,
  parseHtmlTable,
  parseJiraInput,
  parseKeys,
} from '../src'

const csv = (header: string, ...rows: string[]) => parseJiraInput([header, ...rows].join('\n'))

describe('keys', () => {
  it('a key cell is only a key: no text around it', () => {
    const r = csv('Issue key,Summary', 'see DEMO-1,A', 'DEMO-2 and more,B', 'demo-3,C', 'DEMO-4,D')
    expect(r.stories.map((s) => s.key)).toEqual([null, null, 'DEMO-3', 'DEMO-4'])
  })
})

describe('known types in a copied list', () => {
  const types = [
    'story',
    'bug',
    'task',
    'epic',
    'sub-task',
    'subtask',
    'improvement',
    'new feature',
    'technical task',
    'récit',
    'tâche',
    'anomalie',
    'bogue',
    'sous-tâche',
  ]
  it.each(types)('%s is a type, not a title', (type) => {
    const r = parseJiraInput(`${type.toUpperCase()}\tDEMO-1\tA much longer title than the type`)
    expect(r.stories[0]).toMatchObject({
      key: 'DEMO-1',
      type: type.toUpperCase(),
      title: 'A much longer title than the type',
    })
  })
})

describe('header names', () => {
  it.each([
    ['Issue key', 'Summary', 'Issue Type', 'Status', 'URL'],
    ['key', 'title', 'type', 'statut', 'link'],
    ['clé', 'résumé', 'type de ticket', 'état', 'lien'],
    ['Clé de ticket', 'titre', "type d'issue", 'Status', 'issue url'],
    ['Clé de l’ticket', 'name', "type d'élément", 'Status', 'IssueURL'],
    ['IssueKey', 'Summary', 'IssueType', 'Status', 'Url'],
  ])('%s, %s, %s, %s, %s are read', (k, t, ty, st, l) => {
    const r = parseJiraInput(`${k},${t},${ty},${st},${l}\nDEMO-1,Title,Bug,Open,https://a.example/x`)
    expect(r.stories[0]).toEqual({
      key: 'DEMO-1',
      title: 'Title',
      type: 'Bug',
      status: 'Open',
      estimate: null,
      link: 'https://a.example/x',
    })
  })

  it('does not take a column that only contains a name', () => {
    expect(csv('Issue key,Summary,My status report,Linked,Typeset', 'DEMO-1,T,x,y,z').stories[0]).toMatchObject({
      status: '',
      link: null,
      type: '',
    })
    expect(csv('Issue key,Summary,Parent key', 'DEMO-1,T,DEMO-9').stories[0]!.key).toBe('DEMO-1')
    expect(csv('Issue key,Summary,Subtitle', 'DEMO-1,T,Other').stories[0]!.title).toBe('T')
    expect(csv('Issue key,Summary,Issue type name,Status,Statuses', 'DEMO-1,T,x,Open,Closed').stories[0]).toMatchObject(
      { type: '', status: 'Open' },
    )
  })

  it('needs both a key and a title column to call a row a header', () => {
    expect(parseJiraInput('Issue key,Other\nDEMO-1,x').source).toBe('keys')
    expect(parseJiraInput('Other,Summary\nDEMO-1,x').source).toBe('keys')
  })

  it('takes the first column of a kind', () => {
    expect(csv('Issue key,Summary,Summary,Issue key', 'DEMO-1,First,Second,DEMO-2').stories[0]).toMatchObject({
      key: 'DEMO-1',
      title: 'First',
    })
    expect(csv('Issue key,Summary,Status,Status', 'DEMO-1,T,Open,Closed').stories[0]!.status).toBe('Open')
  })

  it.each([
    ['Story Points'],
    ['Story points'],
    ['StoryPoint'],
    ['Story point estimate'],
    ['Points d’effort'],
    ['Points d’histoire'],
    ['Point d’effort'],
    ['Estimation'],
    ['Estimate'],
    ['SP'],
  ])('%s is an estimate column', (name) => {
    expect(csv(`Issue key,Summary,${name}`, 'DEMO-1,T,3').estimateCandidates).toEqual([name])
  })

  it.each([
    ['Original estimate'],
    ['Remaining Estimate'],
    ['Temps estimé'],
    ['Time estimate'],
    ['Σ Story Points'],
    ['Sprint'],
    ['Due date'],
    ['Rank'],
    ['Spent'],
  ])('%s is not an estimate column', (name) => {
    expect(csv(`Issue key,Summary,${name}`, 'DEMO-1,T,3').estimateCandidates).toEqual([])
  })

  it('reads the mapped column even when it is not a known name, and only that one', () => {
    const r = parseJiraInput('Issue key,Summary,Effort,Story Points\nDEMO-1,T,8,3', { estimateColumn: 'Effort' })
    expect(r.estimateColumn).toBe('Effort')
    expect(r.stories[0]!.estimate).toBe('8')
    expect(
      parseJiraInput('Issue key,Summary,Effort,Effort\nDEMO-1,T,8,5', { estimateColumn: 'Effort' }).stories[0]!
        .estimate,
    ).toBe('8')
    expect(parseJiraInput('Issue key,Summary,Effort\nDEMO-1,T,8').estimateColumn).toBeNull()
    expect(parseJiraInput('Key\tTitle\nDEMO-1\tT', { estimateColumn: 'Effort' }).estimateColumn).toBeNull()
  })

  it('does not map a column that is already a field as the estimate', () => {
    expect(parseJiraInput('Issue key,Summary\nDEMO-1,4', { estimateColumn: 'Summary' }).stories[0]).toMatchObject({
      title: '4',
      estimate: null,
    })
  })
})

describe('cells and rows', () => {
  it('fails a row on the largest cell of the row, whatever the column, and accepts a cell at the cap', () => {
    const at = 'x'.repeat(IMPORT_MAX_CELL)
    const r = csv('Issue key,Summary,Other', `DEMO-1,T,${at}`, `DEMO-2,T,${at}y`, `DEMO-3,${at},z`)
    expect(r.errors).toEqual([{ row: 3, reason: 'too-large' }])
    expect(r.stories.map((s) => s.key)).toEqual(['DEMO-1', 'DEMO-3'])
  })

  it('applies the cell cap to a copied list without a header', () => {
    const big = 'y'.repeat(IMPORT_MAX_CELL + 1)
    const r = parseJiraInput(`DEMO-1\tfine\nDEMO-2\t${big}\nDEMO-3\t${'z'.repeat(IMPORT_MAX_CELL)}`)
    expect(r.errors).toEqual([{ row: 2, reason: 'too-large' }])
    expect(r.stories).toHaveLength(2)
  })

  it('numbers rows from 1 without a header and from 2 with one', () => {
    expect(parseJiraInput('\t\nDEMO-1\tA').errors).toEqual([{ row: 1, reason: 'no-key-or-title' }])
    expect(csv('Issue key,Summary', ',').errors).toEqual([{ row: 2, reason: 'no-key-or-title' }])
  })

  it('keeps a row with only a title or only a key, and drops the key of a cell that is no key', () => {
    expect(csv('Issue key,Summary', 'DEMO-1,').stories).toEqual([expect.objectContaining({ key: 'DEMO-1', title: '' })])
    expect(csv('Issue key,Summary', ',T').stories).toEqual([expect.objectContaining({ key: null, title: 'T' })])
  })

  it('bounds type and status', () => {
    const r = csv('Issue key,Summary,Issue Type,Status', `DEMO-1,T,${'t'.repeat(40)},${'s'.repeat(40)}`)
    expect(r.stories[0]!.type).toHaveLength(30)
    expect(r.stories[0]!.status).toHaveLength(30)
    const exact = csv('Issue key,Summary,Issue Type,Status', `DEMO-1,T,${'t'.repeat(30)},${'s'.repeat(30)}`)
    expect(exact.stories[0]).toMatchObject({ type: 't'.repeat(30), status: 's'.repeat(30) })
  })

  it('takes the link of a key cell, and no other column', () => {
    const t =
      '<table><tr><th>Key</th><th>Summary</th></tr><tr><td><a href="https://a.example/DEMO-1">DEMO-1</a></td><td><a href="https://a.example/other">T</a></td></tr></table>'
    expect(parseJiraInput('', { html: t }).stories[0]!.link).toBe('https://a.example/DEMO-1')
    const t2 =
      '<table><tr><th>Key</th><th>Summary</th></tr><tr><td>DEMO-1</td><td><a href="https://a.example/other">T</a></td></tr></table>'
    expect(parseJiraInput('', { html: t2 }).stories[0]!.link).toBeNull()
  })

  it('takes the link of a url column over the one of the key cell', () => {
    const t =
      '<table><tr><th>Key</th><th>Summary</th><th>URL</th></tr><tr><td><a href="https://a.example/k">DEMO-1</a></td><td>T</td><td>https://b.example/u</td></tr></table>'
    expect(parseJiraInput('', { html: t }).stories[0]!.link).toBe('https://b.example/u')
  })

  it('takes the link of the key cell of a copied list without header', () => {
    const t =
      '<table><tr><td>Story</td><td><a href="https://a.example/k">DEMO-1</a></td><td>A long title here</td><td><a href="https://a.example/t">x</a></td></tr></table>'
    const r = parseJiraInput('', { html: t })
    expect(r.stories[0]).toMatchObject({
      key: 'DEMO-1',
      link: 'https://a.example/k',
      type: 'Story',
      title: 'A long title here',
    })
  })

  it('guesses the title as the longest cell, the first of equals, and the status as another cell', () => {
    const r = parseJiraInput('DEMO-1\tabcd\tefgh\tij')
    expect(r.stories[0]).toMatchObject({ title: 'abcd', status: 'efgh' })
    const r2 = parseJiraInput('DEMO-1\tab\tcdef\tghij')
    expect(r2.stories[0]).toMatchObject({ title: 'cdef', status: 'ab' })
    expect(parseJiraInput('DEMO-1\tonly\t\t').stories[0]).toMatchObject({ title: 'only', status: '' })
    expect(parseJiraInput('DEMO-1\t\t\t').stories[0]).toMatchObject({ key: 'DEMO-1', title: '', status: '' })
  })

  it('guesses once: a second key-shaped, type-shaped or numeric cell goes to the rest', () => {
    const r = parseJiraInput('DEMO-1\tDEMO-2 is blocked\tStory\tBug\t3\t5')
    expect(r.stories[0]).toMatchObject({ key: 'DEMO-1', type: 'Story', estimate: '3' })
    const r2 = parseJiraInput('Bug\tStory\tDEMO-1\tShip it')
    expect(r2.stories[0]).toMatchObject({ type: 'Bug', title: 'Ship it' })
    const r3 = parseJiraInput('DEMO-1\tDEMO-2\tDEMO-3\tt')
    expect(r3.stories[0]).toMatchObject({ key: 'DEMO-1', title: 'DEMO-2' })
  })

  it('does not take the key link when the key cell has none', () => {
    const t =
      '<table><tr><td><a href="https://a.example/k">label</a></td><td>DEMO-1</td><td>A long title here</td></tr></table>'
    expect(parseJiraInput('', { html: t }).stories[0]!.link).toBeNull()
  })
})

describe('estimates', () => {
  it('keeps the card length bound', () => {
    expect(ESTIMATE_MAX).toBe(6)
    expect(normalizeEstimate('999.99')).toBe('999.99')
    expect(normalizeEstimate('9999.99')).toBeNull()
    expect(normalizeEstimate('9999.5')).toBe('9999.5')
  })

  it('removes the apostrophe of a formula guard only before a formula character', () => {
    expect(cleanCell("x'=1")).toBe("x'=1")
  })
})

describe('delimiters', () => {
  it('breaks ties and ignores other characters', () => {
    expect(detectDelimiter('a\tb,c')).toBe('\t')
    expect(detectDelimiter('a\tb;c')).toBe('\t')
    expect(detectDelimiter('a\tb,c,d')).toBe(',')
    expect(detectDelimiter('a\tb;c;d')).toBe(';')
    expect(detectDelimiter('a;b')).toBe(';')
    expect(detectDelimiter('a;b,c')).toBe(',')
    expect(detectDelimiter('a')).toBe(',')
    expect(detectDelimiter('a,b;c,d\te')).toBe(',')
  })

  it('reads one-column and uneven rows, and CR LF as one break', () => {
    expect(parseDelimited('a\nb\n', ',', 10).rows).toEqual([['a'], ['b']])
    expect(parseDelimited('a\r\n\r\nb', ',', 10).rows).toEqual([['a'], ['b']])
    expect(parseDelimited('a,b\n,\nc', ',', 10).rows).toEqual([['a', 'b'], ['', ''], ['c']])
    expect(parseDelimited('a\n\n', ',', 10).rows).toEqual([['a']])
    expect(parseDelimited('', ',', 10).rows).toEqual([])
    expect(parseDelimited('a,', ',', 10).rows).toEqual([['a', '']])
    expect(parseDelimited('"a""b"', ',', 10).rows).toEqual([['a"b']])
    expect(parseDelimited('"a"x', ',', 10).rows).toEqual([['ax']])
  })

  it('stops at the row cap, with or without a final break, and says so', () => {
    expect(parseDelimited('a\nb\nc', ',', 2)).toEqual({ rows: [['a'], ['b']], truncated: true, unterminated: false })
    expect(parseDelimited('a\nb\nc\n', ',', 2).truncated).toBe(true)
    expect(parseDelimited('a\nb\n', ',', 2).truncated).toBe(false)
    expect(parseDelimited('a\nb', ',', 2)).toEqual({ rows: [['a'], ['b']], truncated: false, unterminated: false })
    expect(parseDelimited('a\nb\nc', ',', 3).truncated).toBe(false)
  })

  it('caps rows at exactly IMPORT_MAX_ROWS stories, flagging only the one beyond', () => {
    const lines = (n: number) =>
      ['Issue key,Summary', ...Array.from({ length: n }, (_, i) => `DEMO-${i + 1},S`)].join('\n')
    expect(parseJiraInput(lines(IMPORT_MAX_ROWS)).notices).toEqual([])
    const over = parseJiraInput(lines(IMPORT_MAX_ROWS + 1))
    expect(over.notices).toEqual(['too-many-rows'])
    expect(over.stories).toHaveLength(IMPORT_MAX_ROWS)
    const tsv = Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, i) => `DEMO-${i + 1}\tS`).join('\n')
    expect(parseJiraInput(tsv).notices).toEqual(['too-many-rows'])
    expect(parseJiraInput(tsv.split('\n').slice(0, IMPORT_MAX_ROWS).join('\n')).notices).toEqual([])
  })
})

describe('input sizes', () => {
  it('accepts an input at the cap and refuses one byte more, for text and for html', () => {
    const at = (n: number) => 'x'.repeat(n)
    expect(parseJiraInput(at(5_000_000)).notices).not.toContain('input-too-large')
    expect(parseJiraInput(at(5_000_001))).toMatchObject({
      notices: ['input-too-large'],
      source: 'text',
      stories: [],
      errors: [],
      columns: [],
      estimateCandidates: [],
      estimateColumn: null,
    })
    expect(parseJiraInput('DEMO-1', { html: `<td>${at(4_999_990)}` }).notices).not.toContain('input-too-large')
    expect(parseJiraInput('DEMO-1', { html: at(5_000_001) }).notices).toEqual(['input-too-large'])
    expect(parseJiraInput('DEMO-1', { html: at(5_000_000) }).notices).not.toContain('input-too-large')
  })

  it('reads a byte order mark off the first header and an empty result as empty', () => {
    expect(parseJiraInput('﻿Issue key,Summary\nDEMO-1,T').source).toBe('csv')
    expect(parseJiraInput('﻿DEMO-1').source).toBe('keys')
    expect(parseJiraInput('', { html: '<table><tr><td></td></tr></table>' }).errors).toEqual([
      { row: 1, reason: 'no-key-or-title' },
    ])
    expect(parseJiraInput('', { html: '<table><tr></tr></table>' }).notices).toEqual(['empty'])
    expect(parseJiraInput('Key\tTitle').notices).toEqual(['empty'])
  })

  it('does not take an html fragment without a table cell for a table', () => {
    expect(parseJiraInput('DEMO-1', { html: '<table><tr><tx>a</tx></tr></table>' }).source).toBe('keys')
    expect(parseJiraInput('DEMO-1', { html: '<tdx>a' }).source).toBe('keys')
    expect(parseJiraInput('DEMO-1', { html: '<TD>a</TD>' }).source).toBe('table')
    expect(parseJiraInput('', { html: '<th>DEMO-1</th>' }).source).toBe('table')
    expect(parseJiraInput('', { html: '<td\n>DEMO-1</td>' }).stories).toHaveLength(1)
    expect(parseJiraInput('', { html: '<td>DEMO-1</td>' }).stories).toHaveLength(1)
  })

  it('reads a first line that holds a quoted comma as a list, not a table, and leaves a plain first line alone', () => {
    expect(parseJiraInput('"DEMO-1, DEMO-2"').source).toBe('keys')
    expect(parseJiraInput('DEMO-1; DEMO-2').source).toBe('keys')
    expect(parseJiraInput('DEMO-1 DEMO-2').source).toBe('keys')
    expect(parseJiraInput('DEMO-1\nDEMO-2\r\nDEMO-3').stories).toHaveLength(3)
  })

  it('reads the keys of a list when the table has no header', () => {
    expect(parseJiraInput('DEMO-1, DEMO-2').stories.map((s) => s.key)).toEqual(['DEMO-1', 'DEMO-2'])
    expect(parseJiraInput('a,b\nc,d').source).toBe('keys')
    expect(parseJiraInput('a,b\nc,d').notices).toEqual(['empty'])
    expect(parseJiraInput('"a,b\nDEMO-1').notices).toContain('unreadable')
  })
})

describe('keys of a text', () => {
  it('splits on CRLF and LF, keeps each key once and the link of its own line', () => {
    const r = parseKeys(
      'https://a.example/browse/DEMO-1\r\nhttps://a.example/browse/DEMO-1\nDEMO-2 https://a.example/other',
    )
    expect(r.map((s) => [s.key, s.link])).toEqual([
      ['DEMO-1', 'https://a.example/browse/DEMO-1'],
      ['DEMO-2', null],
    ])
    expect(parseKeys('DEMO-1\r\nDEMO-2').map((s) => s.key)).toEqual(['DEMO-1', 'DEMO-2'])
  })

  it('builds a full story and an https link only', () => {
    expect(parseKeys('DEMO-1')[0]).toEqual({
      key: 'DEMO-1',
      title: '',
      type: '',
      status: '',
      estimate: null,
      link: null,
    })
    expect(parseKeys('see https://a.example/x?selectedIssue=demo-7')[0]!.link).toBe(
      'https://a.example/x?selectedIssue=demo-7',
    )
  })

  it('caps the list at the row cap', () => {
    const text = Array.from({ length: IMPORT_MAX_ROWS + 5 }, (_, i) => `DEMO-${i + 1}`).join('\n')
    expect(parseKeys(text)).toHaveLength(IMPORT_MAX_ROWS)
  })

  it('does not match a key inside a longer word', () => {
    expect(parseKeys('1DEMO-1 DEMO-1x _DEMO-2').map((s) => s.key)).toEqual([])
  })
})

describe('decodeUtf8', () => {
  it('decodes well formed bytes and an invalid byte becomes the replacement character', () => {
    expect(decodeUtf8(new TextEncoder().encode('café ½'))).toBe('café ½')
    expect(decodeUtf8(new Uint8Array([0x61, 0xff]))).toBe('a�')
  })
})

describe('html table', () => {
  const rows = (html: string) => parseHtmlTable(html).rows

  it('decodes the entities, named and numeric, and leaves an unknown one alone', () => {
    expect(rows('<td>&amp;|&lt;|&gt;|&quot;|&apos;|&nbsp;|&AMP;</td>')[0]![0]).toBe('&|<|>|"|\'| |&')
    expect(rows('<td>&#65;&#x42;&#X43;</td>')[0]![0]).toBe('ABC')
    expect(rows('<td>&unknown;|&a;|&amp</td>')[0]![0]).toBe('&unknown;|&a;|&amp')
    expect(rows('<td>&#x1F600;&#128512;</td>')[0]![0]).toBe('\u{1F600}\u{1F600}')
    expect(rows('<td>x&#0;y&#x110000;z&#1114112;w</td>')[0]![0]).toBe('xyzw')
    expect(rows('<td>&#x10FFFF;&#1114111;</td>')[0]![0]).toBe('\u{10FFFF}\u{10FFFF}')
    expect(rows('<td>&#xzz;&#12345678;</td>')[0]![0]).toBe('&#xzz;&#12345678;')
  })

  it('reads rows and cells, with th and td, closed or not', () => {
    expect(rows('<table><tr><th>a</th><th>b</th></tr><tr><td>c<td>d</tr></table>')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ])
    expect(rows('<table><tr><td>a</td></tr><tr></tr><tr><td>b</td></tr></table>')).toEqual([['a'], ['b']])
    expect(rows('<tr><td>a</td><tr><td>b</td>')).toEqual([['a'], ['b']])
    expect(rows('<table><tr><td>a</td></table>')).toEqual([['a']])
    expect(rows('<TABLE><TR><TD>A</TD></TR></TABLE>')).toEqual([['A']])
  })

  it('stops at the end of the first table and keeps the text of the last cell when the fragment ends', () => {
    expect(rows('<table><tr><td>a</td></tr></table><table><tr><td>b</td></tr></table>')).toEqual([['a']])
    expect(rows('<table></table><table><tr><td>b</td></tr></table>')).toEqual([['b']])
    expect(rows('<table><tr><td>cut off')).toEqual([['cut off']])
    expect(rows('<table><tr><td>a</td><td>tail <b>bold')).toEqual([['a', 'tail bold']])
    expect(rows('<table><tr><td>a</td></tr>text outside<td>x')).toEqual([['a'], ['x']])
  })

  it('stops at an unterminated tag', () => {
    expect(rows('<table><tr><td>a</td></tr><tr><td>b')).toEqual([['a'], ['b']])
    expect(rows('<table><tr><td>a</td></tr><tr><td b="')).toEqual([['a']])
    expect(rows('<td>a<')).toEqual([['a']])
  })

  it('adds a space for a line break, paragraph or div end, in a cell only', () => {
    expect(rows('<td>a<br>b</td>')[0]![0]).toBe('a b')
    expect(rows('<td><p>a</p><p>b</p></td>')[0]![0]).toBe('a b ')
    expect(rows('<td><div>a</div><div>b</div></td>')[0]![0]).toBe('a b ')
    expect(rows('<td>a<br/>b</td>')[0]![0]).toBe('a b')
    expect(rows('<td>x</td><br><td>y</td>')[0]).toEqual(['x', 'y'])
    expect(rows('<td>a<span>b</span></td>')[0]![0]).toBe('ab')
  })

  it('skips the content of script and style and reads on after them', () => {
    expect(rows('<td>a<script>x<b>y</b></script>b<style>.c{}</style>c</td>')[0]![0]).toBe('abc')
    expect(rows('<td>a<script>x</td><td>no</td>')).toEqual([['a']])
    expect(rows('<td>a<STYLE>x</STYLE>b</td>')[0]![0]).toBe('ab')
    expect(rows('<td>a<script>x</style>y</script>b</td>')[0]![0]).toBe('ab')
  })

  it('reads the first https link of a cell with either quote, and none for another scheme', () => {
    const l = (a: string) => parseHtmlTable(`<td>${a}</td>`).links[0]![0]
    expect(l('<a href="https://a.example/1">x</a><a href="https://a.example/2">y</a>')).toBe('https://a.example/1')
    expect(l("<a href='https://a.example/1'>x</a>")).toBe('https://a.example/1')
    expect(l('<a class="c" href = "https://a.example/1">x</a>')).toBe('https://a.example/1')
    expect(l('<a href="javascript:1">x</a><a href="https://a.example/2">y</a>')).toBeUndefined()
    expect(l('<a>x</a>')).toBeUndefined()
    expect(l('<a href=https://a.example/1>x</a>')).toBeUndefined()
    expect(l('<A HREF="https://a.example/1">x</A>')).toBe('https://a.example/1')
    expect(parseHtmlTable('<a href="https://a.example/1">x</a><td>y</td>').links).toEqual([[undefined]])
    expect(l('<abbr title="t">x</abbr>')).toBeUndefined()
    expect(l('<a href="">x</a>')).toBeUndefined()
  })

  it('stops reading after the row cap', () => {
    const many = Array.from({ length: IMPORT_MAX_ROWS + 10 }, () => '<tr><td>x</td></tr>').join('')
    expect(parseHtmlTable(`<table>${many}</table>`).rows).toHaveLength(IMPORT_MAX_ROWS + 1)
  })
})

describe('header anchors and duplicates', () => {
  it('matches a header name whole, with nothing before or after it', () => {
    expect(csv('Parent key,Issue key,Summary', 'DEMO-9,DEMO-1,T').stories[0]!.key).toBe('DEMO-1')
    expect(csv('Issue keys,Key,Summary', 'DEMO-9,DEMO-1,T').stories[0]!.key).toBe('DEMO-1')
    expect(csv('Subtitle,Issue key,Summary', 'S,DEMO-1,T').stories[0]!.title).toBe('T')
    expect(csv('Summary of it,Issue key,Summary', 'S,DEMO-1,T').stories[0]!.title).toBe('T')
    expect(csv('Issue key,Summary,Zissue type,Issue types', 'DEMO-1,T,x,y').stories[0]!.type).toBe('')
    expect(csv('Issue key,Summary,My status', 'DEMO-1,T,x').stories[0]!.status).toBe('')
    expect(csv('Issue key,Summary,Statuses', 'DEMO-1,T,x').stories[0]!.status).toBe('')
    expect(csv('Issue key,Summary,My link', 'DEMO-1,T,https://a.example/x').stories[0]!.link).toBeNull()
    expect(csv('Issue key,Summary,Linked', 'DEMO-1,T,https://a.example/x').stories[0]!.link).toBeNull()
    expect(csv('Issue key,Summary,Typeset', 'DEMO-1,T,Bug').stories[0]!.type).toBe('')
  })

  it('knows the French names of the key', () => {
    expect(csv('clé,Summary', 'DEMO-1,T').stories[0]!.key).toBe('DEMO-1')
    expect(csv('Clé de ticket,Summary', 'DEMO-1,T').stories[0]!.key).toBe('DEMO-1')
    expect(csv('Clé de l’ticket,Summary', 'DEMO-1,T').stories[0]!.key).toBe('DEMO-1')
    expect(csv('Clé de ticket de,Summary', 'DEMO-1,T').source).toBe('keys')
  })

  it('uses the first column of a kind even when its cell is empty', () => {
    expect(csv('Issue key,Summary,Summary', 'DEMO-1,,Second').stories[0]!.title).toBe('')
    expect(csv('Issue key,Summary,Effort,Effort', 'DEMO-1,T,,5').stories[0]!.estimate).toBeNull()
    expect(
      parseJiraInput('Issue key,Summary,Effort,Effort\nDEMO-1,T,,5', { estimateColumn: 'Effort' }).stories[0]!.estimate,
    ).toBeNull()
  })

  it('has no columns, candidates or estimate column without a header', () => {
    const r = parseJiraInput('DEMO-1\tT', { estimateColumn: 'Effort' })
    expect(r).toMatchObject({ columns: [], estimateCandidates: [], estimateColumn: null, errors: [], notices: [] })
  })

  it('skips empty cells when it looks for the status of a copied list', () => {
    expect(parseJiraInput('DEMO-1\ttitle long\t\tOpen').stories[0]).toMatchObject({
      title: 'title long',
      status: 'Open',
    })
  })

  it('gives a plain result for a key list and an empty one', () => {
    expect(parseJiraInput('DEMO-1')).toEqual({
      source: 'keys',
      stories: [{ key: 'DEMO-1', title: '', type: '', status: '', estimate: null, link: null }],
      errors: [],
      notices: [],
      columns: [],
      estimateCandidates: [],
      estimateColumn: null,
    })
    expect(parseJiraInput('nothing here')).toEqual({
      source: 'keys',
      stories: [],
      errors: [],
      notices: ['empty'],
      columns: [],
      estimateCandidates: [],
      estimateColumn: null,
    })
    expect(parseJiraInput('x'.repeat(5_000_001))).toEqual({
      source: 'text',
      stories: [],
      errors: [],
      notices: ['input-too-large'],
      columns: [],
      estimateCandidates: [],
      estimateColumn: null,
    })
  })

  it('does not link a key to the link of another line', () => {
    expect(parseKeys('DEMO-1 foo\nhttps://a.example/browse/DEMO-1')[0]!.link).toBeNull()
  })

  it('drops a byte order mark only at the start', () => {
    expect(parseJiraInput('xDEMO-1,2').source).toBe('keys')
    expect(parseJiraInput('﻿"Issue key","Summary"\nDEMO-1,T').stories).toHaveLength(1)
    expect(parseJiraInput('DEMO-1﻿DEMO-2').stories.map((s) => s.key)).toEqual(['DEMO-1', 'DEMO-2'])
  })
})

describe('html tags', () => {
  const rows = (html: string) => parseHtmlTable(html).rows

  it('ends a cell at its closing tag and a row at its closing tag', () => {
    expect(rows('<tr><td>a</td>stray<td>b</td></tr>')).toEqual([['a', 'b']])
    expect(rows('<tr><th>a</th>stray<th>b</th></tr>')).toEqual([['a', 'b']])
    expect(rows('<tr><td>a</td></tr><td>b</td>')).toEqual([['a'], ['b']])
    expect(rows('<tr><td>a</tr><td>b</td>')).toEqual([['a'], ['b']])
  })

  it('does not read a tag whose name does not start at the bracket, nor a comment', () => {
    expect(rows('<td>a< td>b</td>')).toEqual([['a b'.replace(' ', '')]])
    expect(rows('<td>a<!-- c -->b</td>')).toEqual([['ab']])
    expect(rows('<td>a<!doctype html>b</td>')).toEqual([['ab']])
    expect(rows('<td>a</>b</td>')).toEqual([['ab']])
  })

  it('does not keep what an unterminated script holds, and keeps the text before it', () => {
    expect(rows('<td>a<script>x')).toEqual([['a']])
    expect(rows('<td>a<style>x')).toEqual([['a']])
    expect(rows('<td>tail')).toEqual([['tail']])
  })

  it('keeps text of a closed cell out of the next one', () => {
    expect(rows('<td>a</td> stray <td>b</td>')).toEqual([['a', 'b']])
    expect(rows('<table>stray<tr><td>a</td></tr></table>')).toEqual([['a']])
  })

  it('reads the first cell of the document from empty text', () => {
    expect(rows('<td>x</td>')).toEqual([['x']])
  })
})

describe('last mutants', () => {
  it('closes the row of a table whose rows are not closed, before the next table', () => {
    expect(parseHtmlTable('<table><tr><td>a</td></table><table><tr><td>b</td></table>').rows).toEqual([['a']])
  })

  it('ends the table at its closing tag even when its last cell is open', () => {
    expect(parseHtmlTable('<table><tr><td>a</table>text<td>b</td>').rows).toEqual([['a']])
  })

  it('leaves an entity it does not know as it is', () => {
    expect(parseHtmlTable('<td>&zzz; &Zzz;</td>').rows).toEqual([['&zzz; &Zzz;']])
  })

  it('reads a row shorter than the header', () => {
    expect(csv('Issue key,Summary,Status', 'DEMO-1').stories[0]).toMatchObject({ key: 'DEMO-1', title: '', status: '' })
  })

  it('keeps no link for an anchor without an href', () => {
    expect(parseHtmlTable('<td><a name="x">k</a></td>').links).toEqual([[undefined]])
  })
})
