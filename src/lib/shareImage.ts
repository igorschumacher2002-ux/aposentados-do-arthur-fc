/** Gera a arte do sorteio (PNG) desenhando direto em um canvas. */
import { displayName, isGK } from '../domain/draw';
import { POSITION_BY_ID } from '../domain/positions';
import { matchSubtitle } from '../domain/share';
import type { DrawRecord, Player, TeamResult } from '../domain/types';

const W = 1080;
const PAD = 56;
const GAP = 28;
const ROW = 58;
const HEAD = 96;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
const BODY = 'Barlow, "Helvetica Neue", Arial, sans-serif';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

export async function renderDrawImage(r: DrawRecord): Promise<HTMLCanvasElement> {
  try {
    await Promise.all([document.fonts.load(`700 40px ${DISPLAY}`), document.fonts.load(`500 28px ${BODY}`)]);
  } catch {
    /* segue com as fontes do sistema */
  }
  const byId = new Map(r.players.map((p) => [p.id, p]));
  const reserves: TeamResult | null = r.reserves.length ? { name: 'Reservas', color: '#8fa69a', playerIds: r.reserves } : null;
  const blocks = [...r.teams, ...(reserves ? [reserves] : [])];
  const cols = r.teams.length <= 3 ? Math.max(2, r.teams.length) : r.teams.length === 4 ? 2 : 3;
  const colW = (W - PAD * 2 - GAP * (cols - 1)) / cols;
  const rows: TeamResult[][] = [];
  for (let i = 0; i < blocks.length; i += cols) rows.push(blocks.slice(i, i + cols));
  const blockH = (t: TeamResult) => HEAD + Math.max(1, t.playerIds.length) * ROW + 20;
  const rowH = rows.map((row) => Math.max(...row.map(blockH)));
  const headerH = 250;
  const H = headerH + rowH.reduce((a, b) => a + b + GAP, 0) + 80;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Gramado em faixas
  ctx.fillStyle = '#0a120e';
  ctx.fillRect(0, 0, W, H);
  for (let y = 0, i = 0; y < H; y += 90, i++) {
    ctx.fillStyle = i % 2 ? 'rgba(47,209,107,0.035)' : 'rgba(47,209,107,0.075)';
    ctx.fillRect(0, y, W, 90);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(W / 2, headerH - 30, 150, 0, Math.PI * 2);
  ctx.stroke();

  // Cabeçalho
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#2fd16b';
  ctx.font = `700 30px ${DISPLAY}`;
  ctx.fillText('APOSENTADOS DO ARTHUR F.C  ·  ESCALAÇÃO', PAD, 78);
  ctx.fillStyle = '#eef5f0';
  ctx.font = `800 82px ${DISPLAY}`;
  ctx.fillText(fit(ctx, r.match.name.toUpperCase(), W - PAD * 2), PAD, 160);
  ctx.fillStyle = '#a9bdb1';
  ctx.font = `500 32px ${BODY}`;
  ctx.fillText(fit(ctx, matchSubtitle(r.match), W - PAD * 2), PAD, 208);

  let y = headerH;
  rows.forEach((row, ri) => {
    row.forEach((team, ci) => {
      const x = PAD + ci * (colW + GAP);
      const h = blockH(team);
      ctx.fillStyle = 'rgba(17,28,22,0.94)';
      roundRect(ctx, x, y, colW, h, 26);
      ctx.fill();
      ctx.save();
      roundRect(ctx, x, y, colW, h, 26);
      ctx.clip();
      ctx.fillStyle = team.color;
      ctx.fillRect(x, y, colW, HEAD - 14);
      ctx.restore();
      ctx.fillStyle = team === reserves ? '#0a120e' : '#ffffff';
      ctx.font = `800 46px ${DISPLAY}`;
      ctx.fillText(fit(ctx, team.name.toUpperCase(), colW - 130), x + 26, y + 57);
      ctx.font = `700 30px ${DISPLAY}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${team.playerIds.length} JOG.`, x + colW - 26, y + 55);
      ctx.textAlign = 'left';

      team.playerIds.forEach((id, i) => {
        const p = byId.get(id) as Player | undefined;
        if (!p) return;
        const py = y + HEAD + i * ROW;
        if (i % 2 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.035)';
          ctx.fillRect(x, py, colW, ROW);
        }
        ctx.fillStyle = '#6f877a';
        ctx.font = `700 30px ${DISPLAY}`;
        ctx.fillText(String(i + 1).padStart(2, '0'), x + 26, py + 39);
        const tag = isGK(p) ? 'GOL' : p.isGuest ? 'CONV' : p.position ? POSITION_BY_ID[p.position].short : '';
        let tagW = 0;
        if (tag) {
          ctx.font = `700 24px ${DISPLAY}`;
          tagW = ctx.measureText(tag).width + 24;
          const tx = x + colW - 22 - tagW;
          ctx.fillStyle = isGK(p) ? '#ffd23f' : 'rgba(255,255,255,0.1)';
          roundRect(ctx, tx, py + 13, tagW, 32, 10);
          ctx.fill();
          ctx.fillStyle = isGK(p) ? '#201a00' : '#c8d6cd';
          ctx.fillText(tag, tx + 12, py + 37);
        }
        ctx.fillStyle = '#eef5f0';
        ctx.font = `600 32px ${BODY}`;
        ctx.fillText(fit(ctx, displayName(p), colW - 100 - tagW - 16), x + 78, py + 40);
      });
    });
    y += rowH[ri] + GAP;
  });

  ctx.fillStyle = '#6f877a';
  ctx.font = `500 24px ${BODY}`;
  ctx.textAlign = 'center';
  ctx.fillText('Aposentados do Arthur F.C', W / 2, H - 36);
  ctx.textAlign = 'left';
  return canvas;
}

export const canvasToBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem.'))), 'image/png'));
