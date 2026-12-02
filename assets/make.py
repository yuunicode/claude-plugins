import sys
out=sys.argv[1]
ICONS={
'house':'<path d="M3 8 8 3.6l5 4.4"/><path d="M4.4 7.4V12h7.2V7.4"/>',
'fork':'<circle cx="5" cy="4" r="1.3"/><circle cx="5" cy="12" r="1.3"/><circle cx="11" cy="6" r="1.3"/><path d="M5 5.3v5.4M11 7.3c0 2.2-6 1.2-6 2.4"/>',
'cloud':'<path d="M5 12.2h6.2a2.5 2.5 0 0 0 .4-5 3.5 3.5 0 0 0-6.8.9A2.1 2.1 0 0 0 5 12.2z"/>',
'tag':'<path d="M3 3.4h4.6l5.2 5.2-4.2 4.2L3.4 7.6z"/><circle cx="5.6" cy="5.9" r="0.6"/>',
}
BLUE,PINK,GREEN,GREY='#0085d9','#d9008f','#00b509','#808080'
def strokes(n,ink,dx): return f'<g transform="translate({dx} 1)" fill="none" stroke="{ink}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">{ICONS[n]}</g>'
def mark(icon,color,style,cloud=False):
    w=40 if cloud else 24
    ink='#ffffff' if style=='solid' else color
    if style=='outline': pill=f'<rect x="0.75" y="0.75" width="{w-1.5}" height="16.5" rx="5" fill="none" stroke="{color}" stroke-opacity="0.6"/>'
    else: pill=f'<rect width="{w}" height="18" rx="5" fill="{color}"'+('' if style=='solid' else ' fill-opacity="0.18"')+'/>'
    return w, pill+strokes(icon,ink,4)+(strokes('cloud',ink,20) if cloud else '')
MARKS={
'head':('house',BLUE,'solid',False),
'worktree':('house',PINK,'tint',False),
'branch':('fork',GREEN,'outline',False),
'synced':('fork',GREEN,'outline',True),
'remote':('cloud',BLUE,'outline',False),
'tag':('tag',GREY,'tint',False),
}
for name,a in MARKS.items():
    w,body=mark(*a)
    open(f'{out}/icon-{name}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w*2}" height="36" viewBox="0 0 {w} 18">{body}</svg>\n')

# preview: a mock of the pane, with a name popping up under the pointer
W,H=760,300
ROW,LANE,PAD=30,18,22
Y0=78
def y(r): return Y0+r*ROW
def x(l): return PAD+l*LANE
rows=[ # lane,color,marks,subject,dim,date
 (0,BLUE,['head+'],'feat: 커밋을 누르면 바뀐 파일을 보여 준다',False,'12-02 11:40'),
 (0,BLUE,[],'fix: 좁은 패널에서는 날짜 칸을 접는다',False,'12-02 10:12'),
 (1,PINK,['worktree'],'feat: 브랜치를 골라서 본다',False,'12-01 17:03'),
 (2,GREEN,['branch'],'docs: 설치하는 법을 적는다',False,'12-01 15:48'),
 (0,BLUE,['tag'],"Merge branch 'feat/select'",True,'12-01 09:30'),
 (0,BLUE,['remote'],'첫 커밋',False,'11-30 08:00'),
]
p=[]
p.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="-apple-system,BlinkMacSystemFont,\'Segoe UI\',\'Noto Sans KR\',sans-serif">')
p.append('''<style>
.tip{animation:tip 6s infinite}.cur{animation:cur 6s infinite}
@keyframes tip{0%,22%{opacity:0}28%,62%{opacity:1}68%,100%{opacity:0}}
@keyframes cur{0%{transform:translate(150px,70px)}22%,66%{transform:translate(0,0)}100%{transform:translate(150px,70px)}}
</style>''')
p.append(f'<rect width="{W}" height="{H}" rx="12" fill="#1f1f1e"/><rect x="0.5" y="0.5" width="{W-1}" height="{H-1}" rx="12" fill="none" stroke="#3a3a38"/>')
p.append('<text x="22" y="30" font-size="14" font-weight="600" fill="#f2f1ec">Git Graph</text>')
p.append('<g font-size="12" fill="#b8b6ae"><text x="22" y="56">Branches:</text><rect x="84" y="42" width="96" height="20" rx="5" fill="#2c2c2a" stroke="#454542"/><text x="94" y="56" fill="#e6e4dc">Show All ▾</text><text x="198" y="56">☑ Show Remote Branches</text><text x="362" y="56">↻ Refresh</text></g>')
# lanes
p.append('<g fill="none" stroke-width="2" stroke-linecap="round">')
p.append(f'<path d="M{x(0)} {y(0)}V{y(5)}" stroke="{BLUE}"/>')
p.append(f'<path d="M{x(1)} {y(2)}V{y(3)}C{x(1)} {y(3)+15} {x(0)} {y(4)-15} {x(0)} {y(4)}" stroke="{PINK}"/>')
p.append(f'<path d="M{x(1)} {y(2)}C{x(1)} {y(2)-15} {x(0)} {y(1)+15} {x(0)} {y(1)}" stroke="{PINK}" stroke-opacity="0"/>')
p.append(f'<path d="M{x(2)} {y(3)}V{y(4)}C{x(2)} {y(4)+15} {x(0)} {y(5)-15} {x(0)} {y(5)}" stroke="{GREEN}"/>')
p.append('</g>')
tipx=tipy=0
for r,(l,c,ms,subj,dim,date) in enumerate(rows):
    cy=y(r)
    if r==0: p.append(f'<circle cx="{x(l)}" cy="{cy}" r="6.5" fill="#1f1f1e" stroke="{c}" stroke-width="1.5"/><circle cx="{x(l)}" cy="{cy}" r="3" fill="{c}"/>')
    else: p.append(f'<circle cx="{x(l)}" cy="{cy}" r="4" fill="{c}"/>')
    cx=PAD+3*LANE+6
    for m in ms:
        cloud=m.endswith('+'); k=m.rstrip('+'); ic,col,st,_=MARKS[k]
        w,body=mark(ic,col,st,cloud)
        p.append(f'<g transform="translate({cx} {cy-9})">{body}</g>')
        if k=='worktree': tipx,tipy=cx,cy
        cx+=w+8
    ink="#8f8d86" if dim else "#e6e4dc"; bold=' font-weight="600"' if r==0 else ''
    p.append(f'<text x="{cx}" y="{cy+4.5}" font-size="13" fill="{ink}"{bold}>{subj}</text>')
    p.append(f'<text x="{W-22}" y="{cy+4.5}" font-size="12" fill="#8f8d86" text-anchor="end">{date}</text>')
# tooltip + pointer
p.append(f'<g class="tip"><rect x="{tipx}" y="{tipy+12}" width="150" height="22" rx="4" fill="{PINK}"/><text x="{tipx+10}" y="{tipy+27}" font-size="12" fill="#fff">feat/branch-select</text></g>')
p.append(f'<g transform="translate({tipx+14} {tipy+2})"><g class="cur"><path d="M0 0v15l4-3.6 2.6 6 2.4-1-2.6-5.9H12z" fill="#fff" stroke="#111" stroke-width="1"/></g></g>')
p.append(f'<text x="22" y="{H-18}" font-size="12" fill="#8f8d86">아이콘에 마우스를 올리면 브랜치 이름이 보입니다</text>')
p.append('</svg>')
open(f'{out}/preview.svg','w').write('\n'.join(p)+'\n')
