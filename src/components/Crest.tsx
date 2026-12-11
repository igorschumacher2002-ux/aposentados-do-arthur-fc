import { useId } from 'react';

const Y = '#ffcc1a';
const K = '#111111';
const FONT = "'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";

/** Caneca de chope (desenhada com a alça à esquerda). */
function Mug() {
  return (
    <g>
      <path d="M-6.5-3.5h-3.2a3 3 0 0 0-3 3v4.2a3 3 0 0 0 3 3h3.2" fill="none" stroke={K} strokeWidth="2.4" />
      <rect x="-6.8" y="-8" width="13.6" height="18" rx="2" fill={K} />
      <path d="M-3-4.5v11M0.4-4.5v11M3.8-4.5v11" stroke={Y} strokeWidth="1.1" strokeLinecap="round" opacity=".55" />
      <path d="M-7.6-7.4a3.2 3.2 0 0 1 2-4.6 3.8 3.8 0 0 1 6-2.2 3.6 3.6 0 0 1 5.8 1.6 3 3 0 0 1 1.6 5.2z" fill="#fff" stroke={K} strokeWidth="1" strokeLinejoin="round" />
    </g>
  );
}

/** Bola murcha: achatada, amassada em cima, com os gomos tortos. */
function FlatBall() {
  return (
    <g>
      <ellipse cx="60" cy="87.2" rx="14" ry="1.8" fill={Y} opacity=".25" />
      <path d="M45.5 80.5c-.6-6.2 3.4-10.6 9-10.9 2.2-.1 3.4 1.6 5.4 1.5 2-.1 3.1-2.2 5.6-1.8 5.4.9 9.3 5.3 8.6 11.2-.5 4.3-6.4 6.3-14.2 6.3s-13.9-1.9-14.4-6.3z" fill="#fff" stroke={Y} strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M56.2 75.2l3.6-1.6 3.7 1.4-.6 3.6-3.4 1.2-3.3-1.3z" fill={K} />
      <path d="M47.6 77.1l3.4-.7 1.6 2.9-1.6 2.6-3.5-.4c-.5-1.5-.4-3 .1-4.4zM68.8 76.6l3.5.4c.6 1.4.8 2.9.4 4.4l-3.4.6-1.7-2.7z" fill={K} />
      <path d="M53.6 71.4l2.2 2.3M66.4 71.5l-2.4 2.2M52.8 84.2l2.2-3M67.2 84.1l-2.1-2.9M59.8 79.8v5.6" stroke={K} strokeWidth=".9" strokeLinecap="round" />
      {/* ar saindo */}
      <path d="M41.4 76.4c-1.6-.4-2.6-1.4-3-2.8M41 80.6c-1.8 0-3.2.6-4.2 1.8M78.6 76.2c1.6-.5 2.6-1.5 2.9-2.9" stroke={Y} strokeWidth="1.1" strokeLinecap="round" fill="none" opacity=".85" />
    </g>
  );
}

/**
 * Escudo do Aposentados do Arthur F.C: medalhão redondo com o nome do clube
 * em volta e, no centro, um brasão com duas canecas brindando e a bola murcha.
 * Em tamanhos pequenos o anel com o nome é omitido para continuar legível.
 */
export function Crest({ size = 40, ring }: { size?: number; ring?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const showRing = ring ?? size >= 72;
  const shield = 'M36 29H84V58C84 76 73.5 88.5 60 95.5 46.5 88.5 36 76 36 58Z';

  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" className="flex-none" style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,.35))' }}>
      <defs>
        <clipPath id={`shield-${uid}`}>
          <path d={shield} />
        </clipPath>
        <path id={`top-${uid}`} d="M15.5 60A44.5 44.5 0 0 1 104.5 60" />
        <path id={`bot-${uid}`} d="M9 60A51 51 0 0 0 111 60" />
      </defs>

      {/* medalhão */}
      <circle cx="60" cy="60" r="58.5" fill={Y} />
      <circle cx="60" cy="60" r="55.5" fill={K} />
      <circle cx="60" cy="60" r="41.5" fill={Y} />
      <circle cx="60" cy="60" r="39.5" fill={K} />

      {showRing ? (
        <g fontFamily={FONT} fontWeight="800" fill={Y}>
          <text fontSize="11.5" letterSpacing="1.1">
            <textPath href={`#top-${uid}`} startOffset="50%" textAnchor="middle">
              APOSENTADOS DO ARTHUR
            </textPath>
          </text>
          <text fontSize="11.5" letterSpacing="2.4">
            <textPath href={`#bot-${uid}`} startOffset="50%" textAnchor="middle">
              F.C
            </textPath>
          </text>
          {/* estrelas nas laterais e ao lado do F.C */}
          {[
            [12.5, 60],
            [107.5, 60],
            [44, 105.4],
            [76, 105.4],
          ].map(([x, y]) => (
            <path key={`${x}`} transform={`translate(${x} ${y}) scale(.36)`} d="M0-9l2.6 5.6 6.1.7-4.5 4.2 1.2 6L0 4.5-5.4 7.5l1.2-6L-8.7-2.7l6.1-.7z" />
          ))}
        </g>
      ) : (
        <g fill={Y}>
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return <circle key={i} cx={60 + Math.cos(a) * 48.5} cy={60 + Math.sin(a) * 48.5} r="2.6" />;
          })}
        </g>
      )}

      {/* brasão: campo amarelo com as canecas em cima, campo preto com a bola embaixo */}
      <g clipPath={`url(#shield-${uid})`}>
        <rect x="30" y="25" width="60" height="36" fill={Y} />
        <rect x="30" y="61" width="60" height="40" fill={K} />
        <path d="M30 59.2h60v3.6H30z" fill={K} />
        <path d="M30 63.4h60" stroke={Y} strokeWidth="1.2" />
        <g transform="translate(52 46.5) rotate(-16)">
          <Mug />
        </g>
        <g transform="translate(68 46.5) rotate(16) scale(-1 1)">
          <Mug />
        </g>
        {/* respingos do brinde */}
        <g fill="#fff" stroke={K} strokeWidth=".7">
          <circle cx="60" cy="32.6" r="1.6" />
          <circle cx="55.8" cy="31.6" r="1.1" />
          <circle cx="64.2" cy="31.6" r="1.1" />
        </g>
        <FlatBall />
      </g>
      <path d={shield} fill="none" stroke={Y} strokeWidth="2.6" strokeLinejoin="round" />
    </svg>
  );
}
