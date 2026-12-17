import { MatchRecord } from '../../types';
import { useTranslation } from '../../hooks/useTranslation';

interface EloRatingChartProps {
  matches: MatchRecord[];
  uid: string;
  currentRating: number;
  title?: string;
}

export function EloRatingChart({
  matches,
  uid,
  currentRating,
  title,
}: EloRatingChartProps) {
  const { t } = useTranslation();

  // Build chronological rating progression from matches (most recent -> oldest in query)
  const chronological = [...matches].reverse();
  const points: Array<{ label: string; rating: number; delta: number }> = [];

  for (let i = 0; i < chronological.length; i += 1) {
    const m = chronological[i];
    const summary = m.playerSummaries.find((p) => p.uid === uid);
    if (!summary) continue;
    const afterRating = summary.ratingBefore + summary.ratingDelta;
    if (points.length === 0) {
      points.push({ label: `#${i + 1}`, rating: summary.ratingBefore, delta: 0 });
    }
    points.push({
      label: `#${i + 1}`,
      rating: afterRating,
      delta: summary.ratingDelta,
    });
  }

  if (points.length === 0) {
    points.push({ label: t('dashboard.kpi.rating'), rating: currentRating, delta: 0 });
  }

  const ratings = points.map((p) => p.rating);
  const minRaw = Math.min(...ratings);
  const maxRaw = Math.max(...ratings);
  const padding = Math.max(25, Math.round((maxRaw - minRaw) * 0.25));
  const minVal = minRaw - padding;
  const maxVal = maxRaw + padding;
  const range = Math.max(1, maxVal - minVal);

  const width = 560;
  const height = 164;
  const padX = 28;
  const padY = 18;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = points.map((pt, index) => {
    const x =
      points.length === 1
        ? padX + innerW / 2
        : padX + (index / (points.length - 1)) * innerW;
    const y = padY + innerH - ((pt.rating - minVal) / range) * innerH;
    return { ...pt, x, y };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`
      : '';

  const latestDelta = points[points.length - 1]?.delta ?? 0;

  return (
    <div className="rounded-2xl zk-card p-6 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
            {title || t('dashboard.kpi.rating')}
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {t('common.elo')} · {points.length > 1 ? `${points.length - 1} ${t('dashboard.kpi.totalGames').toLowerCase()}` : t('dashboard.unranked')}
          </p>
        </div>
        <div className="text-right font-mono">
          <div className="text-xl font-bold tabular-nums text-[#4F46E5] dark:text-[#818CF8]">
            {currentRating}
          </div>
          {latestDelta !== 0 && (
            <div
              className={`text-xs font-semibold tabular-nums ${
                latestDelta > 0
                  ? 'text-[#16A34A] dark:text-[#4ADE80]'
                  : 'text-[#DC2626] dark:text-[#F87171]'
              }`}
            >
              {latestDelta > 0 ? `+${latestDelta}` : latestDelta} {t('common.elo')}
            </div>
          )}
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-40 select-none"
          role="img"
          aria-label={title || t('dashboard.kpi.rating')}
        >
          <defs>
            <linearGradient id="eloAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand-primary)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--brand-primary)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((ratio) => {
            const y = padY + innerH * ratio;
            const val = Math.round(maxVal - range * ratio);
            return (
              <g key={ratio}>
                <line
                  x1={padX}
                  y1={y}
                  x2={width - padX}
                  y2={y}
                  stroke="var(--border-color)"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                <text
                  x={padX - 6}
                  y={y + 3}
                  textAnchor="end"
                  fill="var(--text-secondary)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#eloAreaGrad)" />}

          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--brand-primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c, idx) => (
            <g key={idx}>
              <circle
                cx={c.x}
                cy={c.y}
                r={idx === coords.length - 1 ? 5 : 3.5}
                fill="var(--bg-card)"
                stroke="var(--brand-primary)"
                strokeWidth="2.2"
              />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
