export type RefKind = 'head' | 'local' | 'remote' | 'tag'

/** `also` names the remotes that hold the same branch at the same commit. */
export type Ref = {
  kind: RefKind
  name: string
  hasWorktree: boolean
  also: string
}

/** One commit: its row of the graph, drawn (`svg`) and as glyphs (`glyphs`). */
export type Row = {
  hash: string
  svg: string
  width: number
  glyphs: string
  color: string
  isMerge: boolean
  refs: Ref[]
  date: string
  author: string
  subject: string
}

export type GraphData = {
  rows: Row[]
  graphWidth: number
  current: string
  branches: string[]
  worktreeCount: number
  hasMore: boolean
  error: string
}

/** `selected` empty shows every branch, as Git Graph's "Show All". */
export type GraphView = {
  selected: string[]
  showRemote: boolean
  limit: number
}

export type CommitDetail = { hash: string; lines: string[] }

declare module 'claude-code' {
  interface PluginState {
    'branch-tree': {
      data: Shaped<GraphData>
      view: Shaped<GraphView>
      detail: Shaped<CommitDetail>
    }
  }
}
