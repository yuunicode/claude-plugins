import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'branch-tree',
  component: 'Pane',
  requestId: 'branch-tree',
  props: {
    title: 'Git Graph',
    isFocused: false,
    bodyColumns: 100,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const S = '\u0002'
// main merged feat/x: aaa is the merge, bbb the branch's commit, ccc the root.
const LOG = [
  `aaa1111${S}ccc3333 bbb2222${S}HEAD -> refs/heads/main, refs/remotes/origin/main${S}2026-12-02 10:00${S}me${S}병합 커밋`,
  `bbb2222${S}ccc3333${S}refs/heads/claude/feat-x-0c70d7, refs/heads/old-work, refs/heads/claude/a-very-long-session-branch-name-123abc, tag: refs/tags/v1${S}2026-12-01 09:00${S}me${S}기능 추가`,
  `ccc3333${S}${S}${S}2026-11-30 08:00${S}me${S}첫 커밋`,
].join('\n')

const WORKTREES = [
  'worktree /repo',
  'HEAD aaa1111',
  'branch refs/heads/main',
  '',
  'worktree /repo/wt',
  'HEAD bbb2222',
  'branch refs/heads/claude/feat-x-0c70d7',
  '',
  'worktree /repo/wt2',
  'HEAD bbb2222',
  'branch refs/heads/claude/a-very-long-session-branch-name-123abc',
  '',
].join('\n')

type Ran = { argv: readonly string[] }
function git(calls: string[][], isDirty: boolean) {
  return (_: unknown, e: unknown) => {
    const argv = [...(e as Ran).argv]
    calls.push(argv)
    const sub = argv[1]
    const stdout =
      sub === 'worktree'
        ? WORKTREES
        : sub === 'log'
          ? LOG
          : sub === 'branch'
            ? 'main\n'
            : sub === 'rev-parse'
              ? 'aaa1111\n'
              : sub === 'status'
                ? isDirty
                  ? ' M a.py\n'
                  : ''
                : sub === 'show'
                  ? 'aaa1111\nme · 2026-12-02\n\n병합 커밋\n\n a.py | 2 +-\n'
                  : 'main\nfeat/x\norigin/main\n'

    return {
      value: {
        exitCode: 0,
        stdout,
        stderr: '',
        isStdoutTruncated: false,
        isStderrTruncated: false,
      },
    }
  }
}

test('the pane draws the graph with branch marks, on every surface', async ($, on) => {
  const calls: string[][] = []
  on('command.register', () => ({ value: { command: 'branch-tree' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', git(calls, true))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    // The remote branch at main's own commit joins main's chip: as words on
    // the terminal, as a cloud beside the name where pictures are drawn.
    expect(
      (await ui.find({ type: 'Text', text: /main \| origin/ }))?.text,
    ).toMatch(/main \| origin/)
    // A session's branch reads as its slug, with no mark beside it.
    const session = await ui.find({ type: 'Text', text: /feat-x/ })
    expect(session?.text.trim()).toBe('feat-x')
    expect((await ui.find({ type: 'Text', text: /old-work/ }))?.text.trim()).toBe(
      'old-work',
    )
    // A long name folds to a mark (a picture on the desktop), the name kept
    // for the pointer.
    if (surface === 'terminal')
      expect((await ui.find({ type: 'Text', text: /⌂/ }))?.text.trim()).toBe('⌂')
    if (surface === 'desktop')
      expect(
        (await ui.find({ type: 'Text', text: /a-very-long/ }))?.text,
      ).toBe('a-very-long-session-branch-name')
    expect((await ui.find({ type: 'Text', text: /v1/ }))?.text).toMatch(/v1/)
    expect(
      (await ui.find({ type: 'Text', text: /Uncommitted Changes/ }))?.text,
    ).toBe('Uncommitted Changes (1)')
    await ui.unmount()
  }

  // The desktop draws each row's lanes as a picture, each as wide as the
  // lanes it holds: the root commit's row is one lane, the merge's two.
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const graphs = (await ui.findAll({ type: 'Svg' })).filter(
    one => one.props.alt === 'graph',
  )
  expect(graphs.length).toBe(4)
  expect(graphs.at(-1)?.props.width).toBe(20)
  expect(graphs.at(1)?.props.width).toBe(36)

  expect(
    (await ui.find({ type: 'Text', text: /2026-12-02/ }))?.text,
  ).toMatch(/2026-12-02/)
  await ui.unmount()

  // A narrow pane keeps the description and drops the date.
  const narrow = await $.ui.mount({
    ...PANE,
    props: { ...PANE.props, bodyColumns: 50 },
    surface: 'desktop',
  })
  expect(await narrow.find({ type: 'Text', text: /2026-12-02/ })).toBe(undefined)
  expect(
    (await narrow.find({ type: 'Text', text: /병합 커밋/ }))?.text,
  ).toBe('병합 커밋')
  await narrow.unmount()
})

test('a terminal opens no pane by itself, the desktop does', async ($, on) => {
  const opened: string[] = []
  on('command.register', () => ({ value: { command: 'branch-tree' } }))
  on('ui.open', () => {
    opened.push('open')

    return { value: { isPlaced: true } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', git([], false))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(opened.length).toBe(0)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(opened.length).toBe(1)
})

test('picking a branch asks git for that branch alone', async ($, on) => {
  const calls: string[][] = []
  on('command.register', () => ({ value: { command: 'branch-tree' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', git(calls, false))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const first = calls.filter(argv => argv[1] === 'log').at(-1) ?? []
  expect(first.includes('--branches')).toBe(true)

  await ui.select({ key: 'branches', value: 'feat/x' })
  const second = calls.filter(argv => argv[1] === 'log').at(-1) ?? []
  expect(second.includes('feat/x')).toBe(true)
  expect(second.includes('--branches')).toBe(false)
  await ui.unmount()
})

test('a failed git says so in the pane', async ($, on) => {
  on('command.register', () => ({ value: { command: 'branch-tree' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', () => ({
    value: {
      exitCode: 128,
      stdout: '',
      stderr: 'not a git repository',
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect((await ui.find({ type: 'Text', text: /git 저장소/ }))?.text).toMatch(
    /git 저장소가 아니거나/,
  )
  await ui.unmount()
})
