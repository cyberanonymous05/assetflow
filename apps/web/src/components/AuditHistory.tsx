import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

/** Per-record audit trail tab, shared by all masters and assets. */
export function AuditHistory({ endpoint }: { endpoint: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['history', endpoint],
    queryFn: async () => (await api.get(endpoint)).data,
  });

  if (isLoading) return <Skeleton className="h-24 w-full" />;
  if (!data?.length) return <p className="py-4 text-sm text-muted-foreground">No history recorded.</p>;

  return (
    <ol className="space-y-2">
      {data.map((e: any) => (
        <li key={e.id} className="rounded-md border p-2 text-sm">
          <div className="flex items-center gap-2">
            <Badge variant="muted">{e.action}</Badge>
            <span className="font-medium">{e.userName ?? e.userId ?? 'system'}</span>
            <span className="ml-auto text-xs text-muted-foreground">{new Date(e.at).toLocaleString()}</span>
          </div>
          {e.afterJson && (
            <pre className="mt-1 max-h-32 overflow-auto rounded bg-muted/60 p-1.5 text-[11px] leading-tight">
              {pretty(e.afterJson)}
            </pre>
          )}
        </li>
      ))}
    </ol>
  );
}

function pretty(s: string) {
  try {
    return JSON.stringify(JSON.parse(s), null, 1);
  } catch {
    return s;
  }
}
