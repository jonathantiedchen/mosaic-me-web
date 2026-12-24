import { useState } from 'react';
import type { FeedbackStats, RecentFeedbackItem } from '../../services/feedback';
import { FeedbackList } from './FeedbackList';
import { MetricsCard } from './MetricsCard';

type Filter = 'all' | 'thumbs_up' | 'thumbs_down' | 'comments';

interface FeedbackOverviewProps {
  stats: FeedbackStats | null;
  feedback: RecentFeedbackItem[];
  days: number;
  /** How many items were requested; hitting it means older ones were cut off */
  limit: number;
}

/** Satisfaction summary and a filterable list of every rating and suggestion */
export function FeedbackOverview({ stats, feedback, days, limit }: FeedbackOverviewProps) {
  const [filter, setFilter] = useState<Filter>('all');

  const total = stats?.total ?? 0;
  const up = stats?.thumbs_up ?? 0;
  const down = stats?.thumbs_down ?? 0;
  const upShare = total > 0 ? (up / total) * 100 : 0;

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: total },
    { id: 'thumbs_up', label: 'Thumbs up', count: up },
    { id: 'thumbs_down', label: 'Thumbs down', count: down },
    { id: 'comments', label: 'With suggestions', count: stats?.with_comment ?? 0 },
  ];

  const visible = feedback.filter(item =>
    filter === 'all' ? true
      : filter === 'comments' ? !!item.comment
      : item.feedback_type === filter
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 sm:gap-4">
        <div className="panel p-4 sm:p-5 col-span-2 md:col-span-1">
          <p className="label">Satisfaction</p>
          <p className="font-serif text-title mt-1.5">{total > 0 ? `${stats?.satisfaction_rate}%` : '—'}</p>
          <div
            className="mt-3 mb-2 h-1.5 w-full rounded-full overflow-hidden flex gap-0.5 bg-well"
            role="img"
            aria-label={`${up} thumbs up, ${down} thumbs down`}
          >
            {total > 0 && (
              <>
                <div className="bg-green-500/80" style={{ width: `${upShare}%` }} />
                <div className="bg-red-400/80" style={{ width: `${100 - upShare}%` }} />
              </>
            )}
          </div>
          <p className="text-caption text-text-muted">
            {total > 0
              ? `${up} up, ${down} down in the last ${days} days`
              : `No ratings in the last ${days} days`}
          </p>
        </div>
        <MetricsCard title="Responses" value={total} description={`Last ${days} days`} />
        <MetricsCard title="Suggestions" value={stats?.with_comment ?? 0} description="Ratings with a written comment" />
      </div>

      <div className="flex flex-wrap gap-1" role="group" aria-label="Filter feedback">
        {filters.map(({ id, label, count }) => (
          <button key={id} onClick={() => setFilter(id)} aria-pressed={filter === id} className="choice">
            {label} <span className="text-text-muted font-normal tabular-nums">{count}</span>
          </button>
        ))}
      </div>

      <FeedbackList
        feedback={visible}
        emptyText={total === 0 ? `No feedback in the last ${days} days` : 'Nothing matches this filter'}
      />

      {feedback.length >= limit && (
        <p className="text-caption text-text-muted">
          Showing the latest {limit} responses; the counts above cover the whole period.
        </p>
      )}
    </div>
  );
}
