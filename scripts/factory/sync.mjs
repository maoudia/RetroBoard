#!/usr/bin/env node
// Compiles factory/ (Open Factory Spec 0.2.0) into the files Claude Code and OpenCode read:
// .claude/agents, .opencode/agents, the factory skills of both runtimes and the marked block of AGENTS.md.
// `--check` changes nothing and fails when a generated file differs from factory/ or factory/ is invalid.
import {
  closeSync,
  existsSync,
  ftruncateSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'
import { parse } from 'yaml'

export const HEADER = '<!-- generated from factory/ by scripts/factory/sync.mjs, do not edit -->'
export const BEGIN = '<!-- factory:begin -->'
export const END = '<!-- factory:end -->'
const RUNTIMES = ['.claude', '.opencode']

const ls = (dir) => (existsSync(dir) ? readdirSync(dir).sort() : [])

/** Splits a Markdown file into its YAML frontmatter and body. */
export function frontmatter(text, file) {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text)
  if (!m) throw new Error(`${file}: missing YAML frontmatter`)
  return { data: parse(m[1]) ?? {}, body: m[2].trim() }
}

function validator(root) {
  const ajv = new Ajv2020({ allErrors: true, strict: false })
  const dir = join(root, 'factory/schemas')
  for (const f of ls(dir).filter((f) => f.endsWith('.json')))
    ajv.addSchema(JSON.parse(readFileSync(join(dir, f), 'utf8')), f)
  return (schema, data, file, errors) => {
    if (!ajv.validate(schema, data))
      for (const e of ajv.errors) errors.push(`${file}: ${e.instancePath || '/'} ${e.message}`)
  }
}

function benchmarks(io, workers, errors) {
  for (const b of ls(join(io.f, 'benchmarks'))) {
    const suite = io.yaml(`benchmarks/${b}/suite.yaml`)
    io.check('benchmark-suite.schema.json', suite, `factory/benchmarks/${b}/suite.yaml`, errors)
    const files = ls(join(io.f, 'benchmarks', b, 'tasks')).map((t) => t.replace(/\.yaml$/, ''))
    if ([...(suite.tasks ?? [])].sort().join() !== files.join())
      errors.push(`factory/benchmarks/${b}: tasks list and tasks/*.yaml differ`)
    for (const t of files)
      io.check(
        'benchmark-task.schema.json',
        io.yaml(`benchmarks/${b}/tasks/${t}.yaml`),
        `factory/benchmarks/${b}/${t}`,
        errors,
      )
    const used = (suite.configurations ?? []).flatMap((c) => (c.workers ?? []).map((w) => w.worker))
    for (const w of used.filter((w) => !workers[w])) errors.push(`factory/benchmarks/${b}: unknown worker ${w}`)
  }
}

function stageRefs(io, factory, workers, errors) {
  for (const [n, s] of Object.entries(factory.blueprint?.stages ?? {})) {
    if (!workers[s.worker]) errors.push(`factory/factory.yaml: stage ${n} names unknown worker ${s.worker}`)
    if (s.prompt?.file && !existsSync(join(io.f, s.prompt.file)))
      errors.push(`factory/factory.yaml: stage ${n} prompt ${s.prompt.file} missing`)
  }
}

/** Cross-file rules of OFS that JSON Schema cannot express. */
function invariants(io, { factory, workers, scorers, skills }, errors) {
  const foremen = Object.keys(workers).filter((n) => workers[n].data.workerRole === 'foreman')
  if (foremen.length !== 1) errors.push(`factory/workers: exactly one foreman expected, found ${foremen.length}`)
  stageRefs(io, factory, workers, errors)
  for (const s of scorers)
    for (const w of (s.data.workers ?? []).filter((w) => !workers[w]))
      errors.push(`factory/scorers/${s.n}: unknown worker ${w}`)
  for (const s of skills.filter((s) => io.md(`skills/${s}/SKILL.md`).data.name !== s))
    errors.push(`factory/skills/${s}: SKILL.md needs name: ${s}`)
  return foremen[0]
}

const FLAGS = { model: /--model[ =](\$\{\{.*?\}\}|\S+)/, effort: /--effort[ =](\S+)/, maxTurns: /--max-turns[ =](\d+)/ }

/** What the claude steps of a workflow job pass as --model, --effort and --max-turns (first occurrence each). */
function stepFlags(job) {
  const text = (job.steps ?? []).map((s) => `${s.with?.claude_args ?? ''}\n${s.run ?? ''}`).join('\n')
  return Object.fromEntries(Object.entries(FLAGS).map(([k, re]) => [k, re.exec(text)?.[1]]))
}

/** The central table: schema-valid harness entries, and every workflow job passing exactly its model, effort and turns. */
function budget(io, workers, errors) {
  const { jobs } = io.yaml('budget.yaml')
  for (const [n, j] of Object.entries(jobs)) {
    io.check('common.schema.json#/$defs/harnessOverride', j.harness, `factory/budget.yaml: ${n}`, errors)
    if (j.worker && !workers[j.worker]) errors.push(`factory/budget.yaml: ${n} names unknown worker ${j.worker}`)
    if (!j.workflow) continue
    const file = `.github/workflows/${j.workflow}`
    const path = join(io.root, file)
    const job = existsSync(path) ? parse(readFileSync(path, 'utf8')).jobs?.[j.job] : undefined
    if (!job) {
      errors.push(`factory/budget.yaml: ${n} names ${file} job ${j.job}, which does not exist`)
      continue
    }
    const model = j.opus
      ? `\${{ github.event.label.name == '${j.opus.label}' && 'opus' || '${j.harness.model}' }}`
      : j.harness.model
    const want = { model, effort: j.harness.reasoningLevel, maxTurns: String(j.maxTurns) }
    const got = stepFlags(job)
    for (const k of Object.keys(want))
      if (got[k] !== want[k])
        errors.push(`${file}: job ${j.job} has ${k} ${got[k] ?? '(none)'}, factory/budget.yaml wants ${want[k]}`)
  }
  return jobs
}

/** Reads and validates factory/; returns the model and the list of errors. */
export function load(root) {
  const f = join(root, 'factory')
  const errors = []
  const check = validator(root)
  const yaml = (p) => parse(readFileSync(join(f, p), 'utf8'))
  const md = (p) => frontmatter(readFileSync(join(f, p), 'utf8'), `factory/${p}`)
  const io = { f, check, yaml, md, root }
  const each = (dir, read, schema) =>
    ls(join(f, dir)).map((n) => {
      const item = { n, ...read(n) }
      check(schema, item.data, `factory/${dir}/${n}`, errors)
      return item
    })

  const factory = yaml('factory.yaml')
  check('factory.schema.json', factory, 'factory/factory.yaml', errors)
  const workers = Object.fromEntries(
    each('workers', (n) => md(`workers/${n}/worker.md`), 'worker.schema.json').map((w) => [w.n, w]),
  )
  each('runners', (n) => ({ data: yaml(`runners/${n}`) }), 'runner.schema.json')
  each('automations', (n) => md(`automations/${n}/automation.md`), 'automation.schema.json')
  const scorers = each('scorers', (n) => md(`scorers/${n}/scorer.md`), 'scorer.schema.json')
  benchmarks(io, workers, errors)
  const jobs = budget(io, workers, errors)
  const skills = ls(join(f, 'skills'))
  const foreman = invariants(io, { factory, workers, scorers, skills }, errors)
  return { root, factory, workers, foreman, skills, jobs, errors }
}

const prompt = (root, s) =>
  (typeof s.prompt === 'string' ? s.prompt : readFileSync(join(root, 'factory', s.prompt.file), 'utf8')).trim()
const edges = (to) => (typeof to === 'string' ? `\`${to}\`` : to.map((e) => `\`${e.stage}\` (${e.when})`).join('; '))

/** The foreman text: its worker body and the blueprint, shared by the AGENTS.md block and the foreman agents. */
export function foremanText(model) {
  const { root, factory, workers, foreman } = model
  const bp = factory.blueprint
  const lines = [workers[foreman].body, '', '#### Blueprint', '', `Starts at \`${bp.start.to}\`.`, '']
  for (const [n, s] of Object.entries(bp.stages)) {
    const how = s.worker === bp.worker ? 'inline' : 'child run'
    lines.push(
      `- **${n}** (\`${s.worker}\`, ${how}): ${prompt(root, s).replace(/\s*\n\s*/g, ' ')} Next: ${edges(s.to)}.`,
    )
  }
  return lines.join('\n')
}

const fm = (obj) =>
  `---\n${Object.entries(obj)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
    .join('\n')}\n---\n`

/** Frontmatter of a Claude agent: model, effort and turns come from its row of factory/budget.yaml. */
function claudeFm(n, w, jobs) {
  const job = Object.values(jobs).find((j) => j.worker === n)
  const { model, reasoningLevel: effort } = job?.harness ?? {}
  return fm({ name: n, description: w.data.description, model, effort, maxTurns: job?.maxTurns })
}

/** Every generated file: path relative to the repository root -> content. */
export function render(model) {
  const { root, workers, foreman, skills, jobs } = model
  const out = new Map()
  for (const [n, w] of Object.entries(workers)) {
    const body = `${HEADER}\n\n${n === foreman ? foremanText(model) : w.body}\n`
    const { model: m } = w.data
    out.set(`.claude/agents/${n}.md`, claudeFm(n, w, jobs) + body)
    out.set(
      `.opencode/agents/${n}.md`,
      fm({ description: w.data.description, mode: n === foreman ? 'primary' : 'subagent', model: m }) + body,
    )
  }
  for (const s of skills) {
    const dir = join(root, 'factory/skills', s)
    for (const file of ls(dir)) {
      let text = readFileSync(join(dir, file), 'utf8')
      if (file === 'SKILL.md') text = text.replace(/^(---\n[\s\S]*?\n---\n)/, `$1\n${HEADER}\n`)
      for (const rt of RUNTIMES) out.set(`${rt}/skills/${s}/${file}`, text)
    }
  }
  const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8')
  const i = agents.indexOf(BEGIN)
  const j = agents.indexOf(END)
  if (i < 0 || j < i) throw new Error(`AGENTS.md: markers ${BEGIN} and ${END} missing`)
  out.set('AGENTS.md', `${agents.slice(0, i)}${BEGIN}\n${HEADER}\n\n${foremanText(model)}\n\n${agents.slice(j)}`)
  return out
}

/** OpenSpec skills (owned by the openspec tool in .agents/skills) linked into every runtime. */
export function links(root) {
  const names = ls(join(root, '.agents/skills')).filter((n) => n.startsWith('openspec-'))
  return new Map(RUNTIMES.flatMap((rt) => names.map((n) => [`${rt}/skills/${n}`, `../../.agents/skills/${n}`])))
}

/** Generated files that factory/ no longer produces (only files carrying the header, never plugins). */
function stale(root, out) {
  const found = []
  for (const rt of RUNTIMES) {
    for (const f of ls(join(root, rt, 'agents'))) found.push(`${rt}/agents/${f}`)
    for (const s of ls(join(root, rt, 'skills'))) {
      const p = `${rt}/skills/${s}/SKILL.md`
      if (!lstatSync(join(root, rt, 'skills', s)).isSymbolicLink() && existsSync(join(root, p))) found.push(p)
    }
  }
  return found.filter((p) => !out.has(p) && readFileSync(join(root, p), 'utf8').includes(HEADER))
}

const readOrNull = (abs) => {
  try {
    return readFileSync(abs, 'utf8')
  } catch {
    return null
  }
}

/** Compares and rewrites through one file descriptor, so nothing can swap the file between the read and the write. */
function rewrite(abs, text) {
  mkdirSync(dirname(abs), { recursive: true })
  const fd = openSync(abs, 'a+')
  try {
    if (readFileSync(fd, 'utf8') === text) return false
    ftruncateSync(fd, 0)
    writeSync(fd, text)
    return true
  } finally {
    closeSync(fd)
  }
}

function syncFiles(root, out, write, drift) {
  for (const [p, text] of out) {
    const abs = join(root, p)
    const changed = write ? rewrite(abs, text) : readOrNull(abs) !== text
    if (changed) drift.push(`${p} is out of date`)
  }
}

function syncLinks(root, write, drift) {
  for (const [p, target] of links(root)) {
    const abs = join(root, p)
    if (existsSync(abs) && lstatSync(abs).isSymbolicLink() && readlinkSync(abs) === target) continue
    drift.push(`${p} should link to ${target}`)
    if (!write) continue
    rmSync(abs, { recursive: true, force: true })
    symlinkSync(target, abs)
  }
}

/** Lists the differences between factory/ and the files on disk; with write, fixes them. */
export function sync(root, { write = false } = {}) {
  const model = load(root)
  if (model.errors.length) return { errors: model.errors, drift: [] }
  const out = render(model)
  const drift = []
  syncFiles(root, out, write, drift)
  syncLinks(root, write, drift)
  for (const p of stale(root, out)) {
    drift.push(`${p} is no longer generated`)
    if (write) rmSync(join(root, p))
  }
  return { errors: [], drift }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
  const checkOnly = process.argv.includes('--check')
  const { errors, drift } = sync(root, { write: !checkOnly })
  for (const e of errors) console.error(`factory: ${e}`)
  if (checkOnly) for (const d of drift) console.error(`factory: ${d}`)
  else for (const d of drift) console.log(`factory: fixed, ${d}`)
  if (errors.length || (checkOnly && drift.length)) {
    if (drift.length) console.error('factory: run `pnpm factory:sync` and commit the result')
    process.exit(1)
  }
  if (!drift.length) console.log('factory: in sync')
}
