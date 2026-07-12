import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api } from '@/lib/api';
import { Input } from '@/components/ui/input';
import { Badge, statusVariant } from '@/components/ui/badge';

/** Global omnisearch (assets by code/description/barcode, masters, users). */
export function OmniSearch() {
  const [q, setQ] = React.useState('');
  const [debouncedQ, setDebouncedQ] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const navigate = useNavigate();
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const { data, isFetching } = useQuery({
    queryKey: ['omnisearch', debouncedQ],
    queryFn: async () => (await api.get('/search', { params: { q: debouncedQ } })).data,
    enabled: debouncedQ.trim().length >= 2,
    staleTime: 5000,
  });

  React.useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // keyboard shortcut: '/' focuses search
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === '/' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        ref.current?.querySelector('input')?.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const hasResults =
    data && (data.assets?.length || data.locations?.length || data.categories?.length || data.users?.length || data.custodians?.length);

  return (
    <div ref={ref} className="relative w-full max-w-md">
      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
      <Input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Search assets, barcodes, locations…  ( / )"
        className="pl-8"
        aria-label="Global search"
      />
      {open && q.trim().length >= 2 && (
        <div className="absolute top-11 z-50 w-full rounded-md border bg-card p-2 shadow-md max-h-[80vh] overflow-y-auto">
          {isFetching && <div className="p-2 text-sm text-muted-foreground animate-pulse">Searching...</div>}
          {!isFetching && !hasResults && <div className="p-2 text-sm text-muted-foreground">No matches</div>}
          {data?.assets?.length > 0 && (
            <Section title="Assets">
              {data.assets.map((a: any) => (
                <ResultRow
                  key={a.id}
                  onClick={() => {
                    navigate(`/assets/${a.id}/edit`);
                    setOpen(false);
                  }}
                >
                  <span className="font-mono text-xs">{a.assetCode}</span>
                  <span className="flex-1 truncate">{a.description}</span>
                  <Badge variant={statusVariant(a.status)}>{a.status}</Badge>
                </ResultRow>
              ))}
            </Section>
          )}
          {data?.locations?.length > 0 && (
            <Section title="Locations">
              {data.locations.map((l: any) => (
                <ResultRow key={l.id} onClick={() => { navigate('/masters/locations'); setOpen(false); }}>
                  <span className="flex-1 truncate">{l.name}</span>
                </ResultRow>
              ))}
            </Section>
          )}
          {data?.categories?.length > 0 && (
            <Section title="Categories">
              {data.categories.map((c: any) => (
                <ResultRow key={c.id} onClick={() => { navigate('/masters/categories'); setOpen(false); }}>
                  <span className="flex-1 truncate">{c.name}</span>
                </ResultRow>
              ))}
            </Section>
          )}
          {data?.users?.length > 0 && (
            <Section title="Users">
              {data.users.map((u: any) => (
                <ResultRow key={u.id} onClick={() => { navigate('/masters/users'); setOpen(false); }}>
                  <span className="flex-1 truncate">{u.fullName}</span>
                  <span className="text-xs text-muted-foreground">{u.userId}</span>
                </ResultRow>
              ))}
            </Section>
          )}
          {data?.custodians?.length > 0 && (
            <Section title="Custodians">
              {data.custodians.map((c: any) => (
                <ResultRow key={c.id} onClick={() => { navigate('/settings'); setOpen(false); }}>
                  <span className="flex-1 truncate">{c.name}</span>
                  <span className="text-xs text-muted-foreground">{c.code}</span>
                </ResultRow>
              ))}
            </Section>
          )}
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-1">
      <div className="px-2 py-1 text-[11px] font-semibold uppercase text-muted-foreground">{title}</div>
      {children}
    </div>
  );
}

function ResultRow({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-secondary"
    >
      {children}
    </button>
  );
}
