interface MetricsCardProps {
  title: string;
  value: number | string;
  description?: string;
}

export function MetricsCard({ title, value, description }: MetricsCardProps) {
  return (
    <div className="panel p-4 sm:p-5">
      <p className="label">{title}</p>
      <p className="font-serif text-title mt-1.5 mb-1">
        {typeof value === 'number' ? value.toLocaleString() : value}
      </p>
      {description && <p className="text-caption text-text-muted">{description}</p>}
    </div>
  );
}
