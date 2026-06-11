import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiError } from '@/lib/api';
import { Badge, statusVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore } from '@/stores/auth';
import { formatDate } from '@/lib/utils';

/** Maker-checker queue. Movement requests show From/To side by side. */
export function ApprovalsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Approvals</h1>
      <Tabs defaultValue="MOVEMENT">
        <TabsList>
          <TabsTrigger value="MOVEMENT">Movements</TabsTrigger>
          <TabsTrigger value="DISPOSAL">Disposals</TabsTrigger>
        </TabsList>
        <TabsContent value="MOVEMENT"><PendingList type="MOVEMENT" /></TabsContent>
        <TabsContent value="DISPOSAL"><PendingList type="DISPOSAL" /></TabsContent>
      </Tabs>
    </div>
  );
}

function PendingList({ type }: { type: 'MOVEMENT' | 'DISPOSAL' }) {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [decision, setDecision] = React.useState<'APPROVE' | 'REJECT' | null>(null);
  const [comment, setComment] = React.useState('');

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['approvals', type],
    queryFn: async () => (await api.get('/approvals/pending', { params: { type } })).data,
  });

  const decide = useMutation({
    mutationFn: async () =>
      api.post('/approvals/decide', { requestIds: selected, decision, comment: comment || null }),
    onSuccess: () => {
      toast.success(`${decision === 'APPROVE' ? 'Approved' : 'Rejected'} ${selected.length} request(s)`);
      setSelected([]);
      setDecision(null);
      setComment('');
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['/assets'] });
      queryClient.invalidateQueries({ queryKey: ['dash', 'kpis'] });
    },
    onError: (e) => {
      toast.error(apiError(e));
      setDecision(null);
    },
  });

  if (isLoading) return <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>;
  if (!requests.length)
    return <p className="py-8 text-center text-sm text-muted-foreground">No pending {type.toLowerCase()} requests.</p>;

  return (
    <div className="space-y-3">
      {selected.length > 0 && (
        <div className="flex items-center gap-2 rounded-md border bg-secondary/60 px-3 py-2 text-sm">
          <span className="font-medium">{selected.length} selected</span>
          <Button size="sm" onClick={() => setDecision('APPROVE')}>
            <Check /> Approve
          </Button>
          <Button size="sm" variant="destructive" onClick={() => setDecision('REJECT')}>
            <X /> Reject
          </Button>
        </div>
      )}

      {requests.map((r: any) => (
        <Card key={r.id}>
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Checkbox
                checked={selected.includes(r.id)}
                onCheckedChange={() =>
                  setSelected((s) => (s.includes(r.id) ? s.filter((x) => x !== r.id) : [...s, r.id]))
                }
                aria-label="Select request"
              />
              <Badge variant={statusVariant(r.status)}>{r.status}</Badge>
              <span className="text-sm">
                by <b>{r.maker.fullName}</b> on {formatDate(r.createdAt)}
              </span>
              <Badge variant="muted">approval level {r.currentLevel} of {r.requiredLevel}</Badge>
              {user && user.approveLevel < r.currentLevel && (
                <Badge variant="warning">needs level {r.currentLevel}</Badge>
              )}
            </div>

            {/* assets in the request */}
            <div className="flex flex-wrap gap-1.5">
              {(r.movement?.assets ?? r.disposal?.assets ?? []).map((a: any) => (
                <Badge key={a.asset.id} variant="outline" className="font-mono">
                  {a.asset.assetCode}
                </Badge>
              ))}
            </div>

            {type === 'MOVEMENT' && r.movement && (
              <div className="grid items-center gap-3 rounded-md bg-muted/40 p-3 text-sm md:grid-cols-[1fr_auto_1fr]">
                <SideBlock
                  title="From"
                  location={r.movement.fromLocation?.name}
                  department={r.movement.fromDepartment?.name}
                  custodian={r.movement.fromCustodian?.name}
                />
                <ArrowRight className="mx-auto hidden h-5 w-5 text-primary md:block" />
                <SideBlock
                  title="To"
                  location={r.movement.toLocation?.name}
                  department={r.movement.toDepartment?.name}
                  custodian={r.movement.toCustodian?.name}
                  highlight
                />
                <p className="md:col-span-3"><span className="text-muted-foreground">Reason:</span> {r.movement.reason}</p>
              </div>
            )}

            {type === 'DISPOSAL' && r.disposal && (
              <div className="rounded-md bg-muted/40 p-3 text-sm">
                <p><span className="text-muted-foreground">Disposal reason:</span> <b>{r.disposal.disposalReason?.name}</b></p>
                {r.disposal.remarks && <p><span className="text-muted-foreground">Remarks:</span> {r.disposal.remarks}</p>}
              </div>
            )}

            {/* approval trail */}
            {r.steps?.length > 0 && (
              <div className="text-xs text-muted-foreground">
                {r.steps.map((s: any) => (
                  <div key={s.id}>
                    L{s.level}: {s.decision} by {s.approver?.fullName ?? '—'} {s.decidedAt && `on ${formatDate(s.decidedAt)}`}
                    {s.comment && ` — "${s.comment}"`}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ))}

      <Dialog open={!!decision} onOpenChange={(o) => !o && setDecision(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {decision === 'APPROVE' ? 'Approve' : 'Reject'} {selected.length} request(s)
            </DialogTitle>
          </DialogHeader>
          <Textarea
            rows={3}
            placeholder="Comment (optional, recorded in the approval trail)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDecision(null)}>Cancel</Button>
            <Button
              variant={decision === 'REJECT' ? 'destructive' : 'default'}
              onClick={() => decide.mutate()}
              disabled={decide.isPending}
            >
              {decide.isPending ? 'Submitting…' : `Confirm ${decision?.toLowerCase()}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SideBlock({
  title,
  location,
  department,
  custodian,
  highlight,
}: {
  title: string;
  location?: string;
  department?: string;
  custodian?: string;
  highlight?: boolean;
}) {
  return (
    <div className={highlight ? 'rounded-md border border-primary/40 bg-primary/5 p-2' : 'p-2'}>
      <div className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{title}</div>
      <div><span className="text-muted-foreground">Location:</span> {location ?? '—'}</div>
      <div><span className="text-muted-foreground">Department:</span> {department ?? '—'}</div>
      <div><span className="text-muted-foreground">Custodian:</span> {custodian ?? '—'}</div>
    </div>
  );
}
