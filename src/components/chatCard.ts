// 상담봇 답변의 [결론]·[핵심]·[설명]·[할 일]·[읽은 내용]·[이어서]·[계산기] 표시를 읽어 카드 재료로 나눕니다.
// 표시 형식은 worker/src/prompt.ts 의 '답변 모양'과 짝입니다. 한쪽을 바꾸면 다른 쪽도 함께 고칩니다.
// 표시가 하나도 없으면 null을 돌려주고, 그때는 지금까지처럼 일반 글로 보여 줍니다.
// 형식에서 벗어난 줄은 버리지 않고 일반 글(text)로 남겨서 답변 내용이 사라지지 않게 합니다.

export type KeyCell = { label: string; value: string; basis: string };
export type Block =
  | { kind: 'verdict'; text: string }
  | { kind: 'keys'; cells: KeyCell[] }
  | { kind: 'read'; cells: KeyCell[] } // 사진에서 읽은 항목과 값
  | { kind: 'todo'; text: string }
  | { kind: 'text'; text: string };
export type Card = { blocks: Block[]; asks: string[]; tools: string[] };

const LABEL = /^\s*(?:#{1,6}\s*)?(?:\*\*)?\[\s*(결론|핵심|설명|(?:지금\s*)?할\s*일|(?:사진에서\s*)?읽은\s*내용|이어서(?:\s*물어보기)?|계산기)\s*\](?:\*\*)?\s*:?\s*(.*)$/;
const BULLET = /^(?:[-*•]|\d+[.)])\s+/;
const TABLE_RULE = /^\|?[\s:|-]*-{2,}[\s:|-]*$/;
const MAX_ASKS = 3;
const MAX_ASK_CHARS = 60;
const MAX_TOOLS = 2;

const plain = (s: string) => s.replace(/\*\*/g, '').trim();
const squash = (s: string) => s.replace(/[\s·*[\]]/g, '');

export function parseCard(raw: string, toolTitles: string[]): Card | null {
  const sections: { name: string; lines: string[] }[] = [{ name: '설명', lines: [] }];
  let labelled = false;
  for (const line of raw.replace(/\r/g, '').split('\n')) {
    const m = line.match(LABEL);
    if (m) {
      labelled = true;
      sections.push({ name: m[1].replace(/\s/g, ''), lines: m[2] ? [m[2]] : [] });
    } else {
      sections[sections.length - 1].lines.push(line);
    }
  }
  if (!labelled) return null;

  const card: Card = { blocks: [], asks: [], tools: [] };
  const text = (lines: string[]) => {
    const t = lines.join('\n').trim();
    if (t) card.blocks.push({ kind: 'text', text: t });
  };

  for (const { name, lines } of sections) {
    if (name === '결론') {
      const start = lines.findIndex((l) => l.trim());
      if (start < 0) continue;
      let end = start;
      while (end < lines.length && lines[end].trim()) end++;
      card.blocks.push({ kind: 'verdict', text: plain(lines.slice(start, end).map((l) => l.trim().replace(BULLET, '')).join(' ')) });
      text(lines.slice(end));
    } else if (name === '핵심' || name.endsWith('읽은내용')) {
      const cells: KeyCell[] = [];
      const rest: string[] = [];
      for (const l of lines) {
        const t = l.trim().replace(BULLET, '');
        if (TABLE_RULE.test(t)) { cells.length = 0; continue; } // 표로 쓴 경우 제목 줄은 뺍니다
        const [label, value, ...basis] = t.split(/[|｜]/).map(plain).filter(Boolean);
        if (label && value) cells.push({ label, value, basis: basis.join(' · ') });
        else rest.push(l);
      }
      if (cells.length) card.blocks.push({ kind: name === '핵심' ? 'keys' : 'read', cells });
      text(rest);
    } else if (name.endsWith('할일')) {
      let last = lines.length - 1;
      while (last >= 0 && !BULLET.test(lines[last].trim())) last--;
      const todo = lines.slice(0, last + 1).join('\n').trim();
      if (todo) card.blocks.push({ kind: 'todo', text: todo });
      text(lines.slice(last + 1));
    } else if (name.startsWith('이어서')) {
      const rest: string[] = [];
      for (const l of lines) {
        const q = plain(l.trim().replace(BULLET, ''));
        const isAsk = q.length <= MAX_ASK_CHARS && (BULLET.test(l.trim()) || q.endsWith('?'));
        if (!isAsk) rest.push(l);
        else if (q && !q.endsWith('…') && card.asks.length < MAX_ASKS && !card.asks.includes(q)) card.asks.push(q);
      }
      text(rest);
    } else if (name === '계산기') {
      const rest: string[] = [];
      for (const l of lines) {
        const hit = toolTitles.filter((t) => squash(l).includes(squash(t)));
        hit.forEach((t) => { if (card.tools.length < MAX_TOOLS && !card.tools.includes(t)) card.tools.push(t); });
        if (!hit.length && plain(l).length > 40) rest.push(l); // 목록에 없는 짧은 이름은 버튼도 글도 만들지 않습니다
      }
      text(rest);
    } else {
      text(lines);
    }
  }
  return card.blocks.length ? card : null;
}
