import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { format } from 'date-fns';
import type { AnalyticsSummary } from '../../types';

interface AnalyticsChartProps {
  data: AnalyticsSummary[];
}

// Checked for color blindness and contrast on the panel color
const SERIES = [
  { key: 'visitors', name: 'Visitors', color: '#b8843f' },
  { key: 'mosaics', name: 'Mosaics', color: '#4a90d9' },
  { key: 'downloads', name: 'Downloads', color: '#c2607a' },
] as const;

const TICK = { fill: '#a39b93', fontSize: 12 };

function formatDay(date: string, pattern: string): string {
  try {
    return format(new Date(date), pattern);
  } catch {
    return date;
  }
}

export function AnalyticsChart({ data }: AnalyticsChartProps) {
  // Format data for the chart
  const chartData = data.map(item => ({
    date: item.date,
    visitors: item.unique_visitors,
    mosaics: item.mosaics_created,
    downloads: item.total_downloads,
  })).reverse(); // Reverse to show chronological order

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 mb-5">
        <h2 className="text-headline font-semibold">Per day</h2>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-caption text-text-secondary">
          {SERIES.map(({ key, name, color }) => (
            <li key={key} className="flex items-center gap-2">
              <span className="w-3.5 h-0.5 rounded-full" style={{ backgroundColor: color }} aria-hidden />
              {name}
            </li>
          ))}
        </ul>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="rgb(245 240 232 / 0.08)" />
          <XAxis
            dataKey="date"
            axisLine={false}
            tickLine={false}
            tickMargin={10}
            minTickGap={32}
            tick={TICK}
            tickFormatter={(date) => formatDay(date, 'MMM d')}
          />
          <YAxis axisLine={false} tickLine={false} width={32} allowDecimals={false} tick={TICK} />
          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: 'rgb(245 240 232 / 0.25)' }}
            contentStyle={{
              backgroundColor: '#332e29',
              border: 'none',
              borderRadius: '11px',
              boxShadow: '0 8px 24px rgb(0 0 0 / 0.4)',
              fontSize: '0.8125rem',
              padding: '10px 14px',
            }}
            labelStyle={{ color: '#b8b0a8', marginBottom: '4px' }}
            itemStyle={{ color: '#f5f0e8', padding: '1px 0' }}
            labelFormatter={(label) => formatDay(label, 'MMMM d, yyyy')}
          />
          {SERIES.map(({ key, name, color }) => (
            <Line
              key={key}
              type="linear"
              dataKey={key}
              name={name}
              stroke={color}
              strokeWidth={2}
              dot={chartData.length === 1 ? { r: 4, fill: color, strokeWidth: 0 } : false}
              activeDot={{ r: 5, stroke: '#25211d', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </section>
  );
}
