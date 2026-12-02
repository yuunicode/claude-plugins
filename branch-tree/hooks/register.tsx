import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { CommitDetail, GraphData, GraphView, Ref, Row } from '../types'

const PANE = 'branch-tree'
const TITLE = 'Git Graph'
const STEP = 150
const DETAIL_LINES = 40
const NBSP = ' '
// A branch label wider than this many cells is drawn as its mark alone.
const LONG = 20
const HOVER = 'rgba(128,128,128,0.14)'

// The graph's geometry, in CSS pixels: one lane across, one commit down.
const LANE = 16
const ROW = 26
const PAD = 10
const NODE = 4
// Git Graph's default lane colors.
const COLORS = [
  '#0085d9',
  '#d9008f',
  '#00d90a',
  '#d98500',
  '#a300d9',
  '#ff0000',
  '#00d9cc',
  '#e138e8',
  '#85d900',
  '#dc5b23',
  '#6f24d6',
  '#ffcc00',
]
const GREY = '#808080'
const UNCOMMITTED = '*'
const ALL = '__all'
const SOME = '__some'

const EMPTY: GraphData = {
  rows: [],
  graphWidth: LANE + PAD,
  current: '',
  branches: [],
  worktreeCount: 0,
  hasMore: false,
  error: '',
}
const NO_DETAIL: CommitDetail = { hash: '', lines: [] }

const data = atom({ plugin: 'branch-tree', key: 'data' } as const, EMPTY, {
  shape: 'data-4',
})
const view = atom(
  { plugin: 'branch-tree', key: 'view' } as const,
  { selected: [], showRemote: true, limit: STEP } as GraphView,
  { shape: 'view-4' },
)
const detail = atom(
  { plugin: 'branch-tree', key: 'detail' } as const,
  NO_DETAIL,
  { shape: 'detail-1' },
)

type Commit = {
  hash: string
  parents: string[]
  refs: Ref[]
  date: string
  author: string
  subject: string
}

/** A line of one half-row: from lane `from` at its top to lane `to` below. */
type Segment = { from: number; to: number; half: 0 | 1; lane: number }

function colorOf(lane: number): string {
  return COLORS[lane % COLORS.length] ?? GREY
}

function parseRefs(
  text: string,
  worktrees: Set<string>,
  showRemote: boolean,
): Ref[] {
  const refs: Ref[] = []
  const remotes: string[] = []
  for (const raw of text.split(', ')) {
    const one = raw.trim()
    if (one === '' || one === 'HEAD') continue
    const isHead = one.startsWith('HEAD -> ')
    const full = isHead ? one.slice('HEAD -> '.length) : one
    if (full.startsWith('tag: ')) {
      const name = full.slice('tag: '.length).replace('refs/tags/', '')
      refs.push({ kind: 'tag', name, hasWorktree: false, also: '' })
    } else if (full.startsWith('refs/heads/')) {
      const name = full.slice('refs/heads/'.length)
      refs.push({
        kind: isHead ? 'head' : 'local',
        name,
        hasWorktree: worktrees.has(name),
        also: '',
      })
    } else if (full.startsWith('refs/remotes/')) {
      const name = full.slice('refs/remotes/'.length)
      if (!name.endsWith('/HEAD')) remotes.push(name)
    }
  }
  if (!showRemote) return refs
  // A remote branch at its local branch's commit joins that chip, as Git
  // Graph draws `main | origin`.
  for (const remote of remotes) {
    const slash = remote.indexOf('/')
    const local = refs.find(
      ref =>
        (ref.kind === 'head' || ref.kind === 'local') &&
        ref.name === remote.slice(slash + 1),
    )
    if (local)
      local.also =
        local.also === ''
          ? remote.slice(0, slash)
          : `${local.also}, ${remote.slice(0, slash)}`
    else refs.push({ kind: 'remote', name: remote, hasWorktree: false, also: '' })
  }

  return refs
}

function parseLog(
  stdout: string,
  worktrees: Set<string>,
  showRemote: boolean,
): Commit[] {
  const commits: Commit[] = []
  for (const line of stdout.split('\n')) {
    if (line === '') continue
    const [hash = '', parents = '', refs = '', date = '', author = '', subject = ''] =
      line.split('\u0002')
    commits.push({
      hash,
      parents: parents.split(' ').filter(Boolean),
      refs: parseRefs(refs, worktrees, showRemote),
      date,
      author,
      subject,
    })
  }

  return commits
}

function path(segment: Segment): string {
  const x1 = PAD + LANE * segment.from
  const x2 = PAD + LANE * segment.to
  const y1 = segment.half === 0 ? 0 : ROW / 2
  const y2 = segment.half === 0 ? ROW / 2 : ROW
  const bend = (ROW / 2) * 0.8
  const d =
    x1 === x2
      ? `M${x1} ${y1}L${x2} ${y2}`
      : `M${x1} ${y1}C${x1} ${y1 + bend} ${x2} ${y2 - bend} ${x2} ${y2}`

  return `<path d="${d}" stroke="${colorOf(segment.lane)}"/>`
}

/**
 * Gives every commit a lane and draws its row of the graph. Commits come
 * children first (`--date-order`), so a lane waits for the parent it leads to.
 */
function layout(commits: Commit[], head: string): Row[] {
  const lanes: (string | null)[] = []
  const laid: { commit: Commit; col: number; segments: Segment[] }[] = []
  let widest = 1

  for (const commit of commits) {
    const before = lanes.slice()
    let col = before.indexOf(commit.hash)
    if (col < 0) {
      col = lanes.indexOf(null)
      if (col < 0) col = lanes.length
      lanes[col] = null
    }
    const segments: Segment[] = []
    before.forEach((waits, lane) => {
      if (waits === null || waits === undefined) return
      segments.push({
        from: lane,
        to: waits === commit.hash ? col : lane,
        half: 0,
        lane,
      })
    })
    for (let lane = 0; lane < lanes.length; lane++)
      if (lanes[lane] === commit.hash) lanes[lane] = null
    lanes.forEach((waits, lane) => {
      if (waits) segments.push({ from: lane, to: lane, half: 1, lane })
    })
    commit.parents.forEach((parent, nth) => {
      let lane = lanes.indexOf(parent)
      if (lane < 0) {
        lane = nth === 0 ? col : lanes.indexOf(null)
        if (lane < 0) lane = lanes.length
        lanes[lane] = parent
      }
      segments.push({ from: col, to: lane, half: 1, lane })
    })
    widest = Math.max(widest, lanes.length, col + 1)
    while (lanes.length > 0 && lanes[lanes.length - 1] === null) lanes.pop()
    laid.push({ commit, col, segments })
  }

  return laid.map(({ commit, col, segments }) => {
    const isLoose = commit.hash === UNCOMMITTED
    const color = isLoose ? GREY : colorOf(col)
    const x = PAD + LANE * col
    // Each row is as wide as the lanes it draws, so a quiet stretch of the
    // history leaves its room to the description.
    const reach = segments.reduce(
      (most, one) => Math.max(most, one.from, one.to),
      col,
    )
    const width = PAD * 2 + LANE * reach
    const node = isLoose
      ? `<circle cx="${x}" cy="${ROW / 2}" r="${NODE}" fill="none" stroke="${GREY}"/>`
      : commit.hash === head
        ? `<circle cx="${x}" cy="${ROW / 2}" r="${NODE + 2.5}" fill="none" stroke="${color}" stroke-width="1.5"/>` +
          `<circle cx="${x}" cy="${ROW / 2}" r="${NODE - 1}" fill="${color}"/>`
        : `<circle cx="${x}" cy="${ROW / 2}" r="${NODE}" fill="${color}"/>`
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${ROW}" viewBox="0 0 ${width} ${ROW}">` +
      `<g fill="none" stroke-width="2" stroke-linecap="round">${segments.map(path).join('')}</g>` +
      `${node}</svg>`
    let glyphs = ''
    for (let lane = 0; lane < widest; lane++)
      glyphs +=
        lane === col
          ? '●'
          : segments.some(one => one.from === lane || one.to === lane)
            ? '│'
            : NBSP

    return {
      hash: commit.hash,
      svg,
      width,
      glyphs,
      color,
      isMerge: commit.parents.length > 1,
      refs: commit.refs,
      date: commit.date,
      author: commit.author,
      subject: commit.subject,
    }
  })
}

function graphWidthOf(rows: Row[]): number {
  return rows.reduce((most, row) => Math.max(most, row.width), PAD * 2)
}

async function load($: EngineInterface): Promise<void> {
  try {
    const { selected, showRemote, limit } = await read($, view)
    const trees = await $.process.run([
      'git',
      'worktree',
      'list',
      '--porcelain',
    ])
    if (trees.exitCode !== 0) {
      await update($, data, () => ({
        ...EMPTY,
        error: 'git 저장소가 아니거나 git을 실행하지 못했습니다.',
      }))

      return
    }
    const worktrees = new Set<string>()
    for (const line of trees.stdout.split('\n'))
      if (line.startsWith('branch refs/heads/'))
        worktrees.add(line.slice('branch refs/heads/'.length))

    const listed = await $.process.run([
      'git',
      'for-each-ref',
      '--format=%(refname:short)',
      'refs/heads',
      ...(showRemote ? ['refs/remotes'] : []),
    ])
    const branches = listed.stdout
      .split('\n')
      .filter(name => name !== '' && !name.endsWith('/HEAD') && name !== 'origin')
    // A branch deleted since it was picked is no longer asked for.
    const picked = selected.filter(name => branches.includes(name))
    if (picked.length !== selected.length)
      await update($, view, now => ({ ...now, selected: picked }))

    const log = await $.process.run([
      'git',
      'log',
      '--date-order',
      '--decorate=full',
      '--date=format:%Y-%m-%d %H:%M',
      '-n',
      String(limit),
      '--pretty=format:%H%x02%P%x02%D%x02%ad%x02%an%x02%s',
      ...(picked.length > 0
        ? picked
        : ['--branches', '--tags', ...(showRemote ? ['--remotes'] : []), 'HEAD']),
      '--',
    ])
    if (log.exitCode !== 0) {
      await update($, data, () => ({
        ...EMPTY,
        branches,
        error: log.stderr.trim().slice(0, 300) || 'git log가 실패했습니다.',
      }))

      return
    }
    const commits = parseLog(log.stdout, worktrees, showRemote)
    const head = (await $.process.run(['git', 'rev-parse', 'HEAD'])).stdout.trim()
    const dirty = (await $.process.run(['git', 'status', '--porcelain'])).stdout
      .split('\n')
      .filter(Boolean).length
    // Uncommitted changes sit above HEAD, as Git Graph draws them.
    if (dirty > 0 && commits.some(commit => commit.hash === head))
      commits.unshift({
        hash: UNCOMMITTED,
        parents: [head],
        refs: [],
        date: '',
        author: '*',
        subject: `Uncommitted Changes (${dirty})`,
      })
    const rows = layout(commits, head)
    const current = await $.process.run(['git', 'branch', '--show-current'])
    await update($, data, () => ({
      rows,
      graphWidth: graphWidthOf(rows),
      current: current.stdout.trim(),
      branches,
      worktreeCount: worktrees.size,
      hasMore: commits.length >= limit,
      error: '',
    }))
  } catch (error) {
    await update($, data, () => ({
      ...EMPTY,
      error: `읽지 못했습니다: ${String(error).slice(0, 200)}`,
    }))
  }
}

async function toggleDetail($: EngineInterface, hash: string): Promise<void> {
  const open = await read($, detail)
  if (open.hash === hash) {
    await update($, detail, () => NO_DETAIL)

    return
  }
  const shown =
    hash === UNCOMMITTED
      ? await $.process.run(['git', 'status', '--short'])
      : await $.process.run([
          'git',
          'show',
          '--stat',
          '--date=iso',
          '--format=%H%n%an · %ad%n%n%B',
          hash,
        ])
  const lines = shown.stdout.replace(/\s+$/, '').split('\n')
  const cut = lines.length > DETAIL_LINES
  await update($, detail, () => ({
    hash,
    lines: cut
      ? [...lines.slice(0, DETAIL_LINES), `… ${lines.length - DETAIL_LINES}줄 더`]
      : lines,
  }))
}

async function pick($: EngineInterface, value: string): Promise<void> {
  if (value === SOME) return
  await update($, view, now => ({
    ...now,
    selected:
      value === ALL
        ? []
        : now.selected.includes(value)
          ? now.selected.filter(name => name !== value)
          : [...now.selected, value],
  }))
  await load($)
}

function cells(text: string): number {
  let count = 0
  for (const char of text) count += (char.codePointAt(0) ?? 0) >= 0x1100 ? 2 : 1

  return count
}

/** A session's branch, `claude/<slug>-<6 hex>`, reads as its slug alone. */
function shortName(name: string): string {
  const found = /^claude\/(.+)-[0-9a-f]{6}$/.exec(name)

  return found ? (found[1] ?? name) : name
}

function refLabel(ref: Ref): string {
  const name = shortName(ref.name)
  if (ref.kind === 'tag') return `◇ ${name}`

  return ref.also === '' ? name : `${name} | ${ref.also}`
}

/** How a ref's chip is painted: the checked-out branch solid, a branch with a
 *  worktree tinted, any other in its lane's color alone. */
function chip(
  ref: Ref,
  color: string,
  isTinted: boolean,
): { ink: string; fill: string | undefined } {
  if (ref.kind === 'head') return { ink: '#ffffff', fill: color }
  if (ref.kind === 'tag')
    return isTinted
      ? { ink: GREY, fill: 'rgba(128,128,128,0.18)' }
      : { ink: '#ffffff', fill: GREY }
  if (!ref.hasWorktree) return { ink: color, fill: undefined }

  return isTinted
    ? { ink: color, fill: `${color}2e` }
    : { ink: '#ffffff', fill: color }
}

const ICONS = {
  house: '<path d="M3 8 8 3.6l5 4.4"/><path d="M4.4 7.4V12h7.2V7.4"/>',
  fork: '<circle cx="5" cy="4" r="1.3"/><circle cx="5" cy="12" r="1.3"/><circle cx="11" cy="6" r="1.3"/><path d="M5 5.3v5.4M11 7.3c0 2.2-6 1.2-6 2.4"/>',
  cloud:
    '<path d="M5 12.2h6.2a2.5 2.5 0 0 0 .4-5 3.5 3.5 0 0 0-6.8.9A2.1 2.1 0 0 0 5 12.2z"/>',
  tag: '<path d="M3 3.4h4.6l5.2 5.2-4.2 4.2L3.4 7.6z"/><circle cx="5.6" cy="5.9" r="0.6"/>',
} as const

type IconName = keyof typeof ICONS

function strokes(name: IconName, ink: string, dx: number): string {
  return `<g transform="translate(${dx} 1)" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</g>`
}

/** A house for a branch with a worktree, a fork for a branch alone. */
function branchIcon(ref: Ref): IconName {
  if (ref.kind === 'tag') return 'tag'
  if (ref.kind === 'remote') return 'cloud'

  return ref.hasWorktree ? 'house' : 'fork'
}

/**
 * A folded branch's mark, drawn as a rounded pill holding its icon, and a
 * cloud beside it when a remote holds the branch too.
 */
function mark(ref: Ref, color: string): { svg: string; width: number } {
  const isSolid = ref.kind === 'head'
  const isTag = ref.kind === 'tag'
  const tone = isTag ? GREY : color
  const ink = isSolid ? '#ffffff' : tone
  const width = ref.also === '' ? 24 : 40
  const pill =
    isSolid || isTag || ref.hasWorktree
      ? `<rect width="${width}" height="18" rx="5" fill="${tone}"${isSolid ? '' : ' fill-opacity="0.18"'}/>`
      : `<rect x="0.75" y="0.75" width="${width - 1.5}" height="16.5" rx="5" fill="none" stroke="${tone}" stroke-opacity="0.45"/>`

  return {
    width,
    svg:
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="18" viewBox="0 0 ${width} 18">` +
      pill +
      strokes(branchIcon(ref), ink, 4) +
      (ref.also === '' ? '' : strokes('cloud', ink, 20)) +
      '</svg>',
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'branch-tree',
      description: '모든 브랜치의 커밋 그래프를 패널로 연다',
    })
    await load($)
    // The pane is for the desktop app: a terminal opens it by the command.
    if (e.surface !== 'terminal') void $.ui.open({ id: PANE, title: TITLE })

    return next(e)
  })

  on('command.run', { command: 'branch-tree' }, async $ => {
    await load($)
    await $.ui.open({ id: PANE, title: TITLE })

    return { text: 'Git Graph 패널을 열었습니다.' }
  })

  // A git command the session ran may have moved a branch: read again.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const ran = await next(e)
    const command = String((e as { command?: unknown }).command ?? '')
    if (/\bgit\b/.test(command)) await load($)

    return ran
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const table = $.ui.resolve(e)
    const { Box, Text, Button, Select } = table
    const Svg = e.surface === 'terminal' ? undefined : $.ui.resolve(e).Svg
    const graph = await read($, data)
    const opts = await read($, view)
    const open = await read($, detail)

    if (e.props.placement === 'widget')
      return (
        <Box flexDirection="column">
          <Text bold>{graph.current || '(분리된 HEAD)'}</Text>
          <Text dimColor>
            브랜치 {graph.branches.length} · 워크트리 {graph.worktreeCount}
          </Text>
        </Box>
      )

    const columns = e.props.bodyColumns
    // A narrow pane keeps the description and lets the other columns go.
    const hasDate = columns >= 64
    const isWide = columns >= 120
    const isTinted = e.surface !== 'terminal'
    const chosen = opts.selected
    const options = [
      { value: ALL, label: 'Show All' },
      ...(chosen.length > 1
        ? [{ value: SOME, label: `${chosen.length}개 선택됨` }]
        : []),
      ...graph.branches.map(name => ({
        value: name,
        label: `${chosen.includes(name) ? '☑' : '☐'} ${name}`,
      })),
    ]
    const shown =
      chosen.length === 0
        ? ALL
        : chosen.length === 1 && graph.branches.includes(chosen[0] ?? '')
          ? (chosen[0] ?? ALL)
          : SOME

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={1} flexWrap="wrap" alignItems="center">
          <Select
            key="branches"
            label="Branches:"
            options={options}
            value={options.some(one => one.value === shown) ? shown : ALL}
            onSelect={value => pick($, value)}
          />
          <Button
            key="remote"
            plain
            onPress={async () => {
              await update($, view, now => ({
                ...now,
                showRemote: !now.showRemote,
              }))
              await load($)
            }}
          >
            {`${opts.showRemote ? '☑' : '☐'} Show Remote Branches`}
          </Button>
          <Button key="refresh" plain onPress={() => load($)}>
            ↻ Refresh
          </Button>
        </Box>
        {graph.error !== '' && <Text color="error">{graph.error}</Text>}
        {graph.error === '' && graph.rows.length === 0 && (
          <Text dimColor>커밋이 없습니다.</Text>
        )}
        <Box flexDirection="column" marginTop={1}>
          {graph.rows.map((row, index) => {
            const isLoose = row.hash === UNCOMMITTED
            const isHead = row.refs.some(ref => ref.kind === 'head')

            return (
              <Box flexDirection="column">
                <Box
                  key={`row-${index}`}
                  flexDirection="row"
                  alignItems="center"
                  hover={{ backgroundColor: HOVER }}
                >
                  <Box flexShrink={0}>
                    {Svg ? (
                      <Svg
                        source={row.svg}
                        alt="graph"
                        width={row.width}
                        height={ROW}
                      />
                    ) : (
                      <Text mono color={row.color}>
                        {row.glyphs}
                        {NBSP}
                      </Text>
                    )}
                  </Box>
                  {row.refs.map((ref, at) => {
                    const label = refLabel(ref)
                    const { ink, fill } = chip(ref, row.color, isTinted)
                    const isFolded =
                      ref.kind !== 'tag' && cells(shortName(ref.name)) > LONG
                    if (!Svg)
                      return (
                        <Box flexShrink={0} marginLeft={1}>
                          <Text color={ink} backgroundColor={fill}>
                            {NBSP}
                            {isFolded
                              ? ref.hasWorktree
                                ? '⌂'
                                : '⑂'
                              : label}
                            {NBSP}
                          </Text>
                        </Box>
                      )
                    // Where pictures are drawn every ref is its mark alone; the
                    // pointer shows the name.
                    {
                      const folded = mark(ref, row.color)

                      return (
                        <Box
                          key={`r-${row.hash}-${index}-${at}`}
                          flexShrink={0}
                          marginLeft={1}
                        >
                          <Svg
                            source={folded.svg}
                            alt={label}
                            width={folded.width}
                            height={18}
                          />
                          <Box
                            position="absolute"
                            top={1}
                            left={0}
                            display="none"
                            hover={{ display: 'flex' }}
                            backgroundColor={
                              ref.kind === 'tag' ? GREY : row.color
                            }
                            paddingX={1}
                          >
                            <Text size="footnote" color="#ffffff">
                              {ref.kind === 'tag'
                                ? shortName(ref.name)
                                : label}
                            </Text>
                          </Box>
                        </Box>
                      )
                    }
                  })}
                  <Box flexGrow={1} flexShrink={1} minWidth={0}>
                    <Button
                      key={`c-${row.hash}-${index}`}
                      plain
                      onPress={() => toggleDetail($, row.hash)}
                    >
                      <Text
                        dimColor={isLoose || row.isMerge}
                        italic={isLoose}
                        bold={isHead}
                        wrap="truncate-end"
                        maxLines={1}
                      >
                        {row.subject}
                      </Text>
                    </Button>
                  </Box>
                  {hasDate && (
                    <Box width={17} flexShrink={0}>
                      <Text
                        size="footnote"
                        tabular
                        dimColor
                        wrap="truncate-end"
                      >
                        {row.date === '' ? NBSP : row.date}
                      </Text>
                    </Box>
                  )}
                  {isWide && (
                    <Box width={14} flexShrink={0}>
                      <Text size="footnote" dimColor wrap="truncate-end">
                        {row.author}
                      </Text>
                    </Box>
                  )}
                  {isWide && (
                    <Box width={9} flexShrink={0}>
                      <Text size="footnote" dimColor mono>
                        {isLoose ? '*' : row.hash.slice(0, 8)}
                      </Text>
                    </Box>
                  )}
                </Box>
                {open.hash === row.hash && (
                  <Box
                    flexDirection="column"
                    marginLeft={Math.ceil(row.width / 8)}
                    marginBottom={1}
                    paddingX={1}
                    borderStyle="round"
                    borderDimColor
                  >
                    {open.lines.map((line, at) => (
                      <Text
                        size="footnote"
                        mono
                        dimColor={at !== 3}
                        wrap="truncate-end"
                      >
                        {line === '' ? NBSP : line}
                      </Text>
                    ))}
                  </Box>
                )}
              </Box>
            )
          })}
        </Box>
        {graph.hasMore && (
          <Button
            key="more"
            onPress={async () => {
              await update($, view, now => ({
                ...now,
                limit: now.limit + STEP,
              }))
              await load($)
            }}
          >
            Load More Commits
          </Button>
        )}
      </Box>
    )
  })
}
