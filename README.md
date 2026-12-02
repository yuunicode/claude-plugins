# claude-plugins

Claude Code용 플러그인 모음.

## branch-tree — Git Graph 패널

Claude 데스크톱 앱(Code 탭)의 채팅 옆 패널에 모든 브랜치의 커밋 그래프를 그린다.
VS Code Git Graph와 같은 모양이다.

<p align="center"><img src="assets/preview.svg" width="760" alt="Git Graph 패널 미리보기: 커밋 그래프와 브랜치 아이콘, 마우스를 올리면 뜨는 브랜치 이름"></p>

- 세션이 시작하면 저절로 열리고, `/branch-tree`로 다시 연다.
- 브랜치 고르기, 원격 브랜치 보기, 더 불러오기.
- 커밋을 누르면 바뀐 파일 목록이 열린다.
- 패널이 좁아지면 날짜·작성자 칸부터 사라지고 커밋 설명은 남는다.

### 아이콘 읽는 법

브랜치와 태그는 이름 대신 아이콘으로 나온다. **아이콘에 마우스를 올리면 이름이 보인다.**
색은 그 브랜치가 지나는 그래프 선의 색이다.

| 아이콘 | 모양 | 뜻 |
| :---: | --- | --- |
| <img src="assets/icon-head.svg" height="20" alt="집, 속을 꽉 채운 칸"> | 집, 속을 꽉 채운 칸 | 지금 체크아웃한 브랜치 |
| <img src="assets/icon-worktree.svg" height="20" alt="집, 옅게 채운 칸"> | 집, 옅게 채운 칸 | 워크트리가 있는 브랜치 |
| <img src="assets/icon-branch.svg" height="20" alt="브랜치 모양, 테두리만"> | 브랜치 모양, 테두리만 | 워크트리가 없는 브랜치 |
| <img src="assets/icon-synced.svg" height="20" alt="옆에 구름이 붙음"> | 옆에 구름이 붙음 | 원격에도 같은 커밋으로 올라가 있는 브랜치 |
| <img src="assets/icon-remote.svg" height="20" alt="구름만"> | 구름만 | 원격에만 있는 브랜치 |
| <img src="assets/icon-tag.svg" height="20" alt="회색 태그"> | 회색 태그 | 태그 |

그래프의 점 가운데 고리가 둘러진 것은 지금 체크아웃한 커밋이고, 맨 위의 속이 빈 회색
점은 아직 커밋하지 않은 변경이다.

### 설치

```bash
claude plugin marketplace add yuunicode/claude-plugins
```

```bash
claude plugin install branch-tree@local-plugins
```

설치한 뒤 데스크톱 앱에서 새 세션을 열면 패널이 뜬다. 터미널에서는 저절로 열리지 않는다.
