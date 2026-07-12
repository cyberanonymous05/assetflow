import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, apiError } from '@/lib/api';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { motion, AnimatePresence } from 'framer-motion';
import { Badge } from '@/components/ui/badge';
import { useAuthStore } from '@/stores/auth';

export function MaintenanceBoardPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [showForm, setShowForm] = React.useState(false);
  const [formData, setFormData] = React.useState({
    assetId: '',
    title: '',
    description: '',
  });

  const { data: kanbanData, isLoading } = useQuery({
    queryKey: ['maintenance', 'kanban'],
    queryFn: async () => (await api.get('/maintenance/kanban')).data,
  });

  const { data: assetsData } = useQuery({
    queryKey: ['assets'],
    queryFn: async () => (await api.get('/assets')).data,
    enabled: showForm,
  });

  const invalidateKanban = () => {
    queryClient.invalidateQueries({ queryKey: ['maintenance', 'kanban'] });
  };

  const createRequest = useMutation({
    mutationFn: async (payload: typeof formData) =>
      api.post('/maintenance', { ...payload, priority: 'MEDIUM' }),
    onSuccess: () => {
      toast.success('Maintenance request created');
      invalidateKanban();
      setShowForm(false);
      setFormData({ assetId: '', title: '', description: '' });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const decisionMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      api.post(`/maintenance/${id}/decision`, { status }),
    onSuccess: () => {
      toast.success('Decision recorded');
      invalidateKanban();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const assignMutation = useMutation({
    mutationFn: async (id: string) =>
      api.post(`/maintenance/${id}/assign`, { technicianId: user?.id }),
    onSuccess: () => {
      toast.success('Assigned to you');
      invalidateKanban();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const startMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/maintenance/${id}/start`),
    onSuccess: () => {
      toast.success('Maintenance started');
      invalidateKanban();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const resolveMutation = useMutation({
    mutationFn: async (id: string) =>
      api.post(`/maintenance/${id}/resolve`, { resolution: 'Fixed' }),
    onSuccess: () => {
      toast.success('Maintenance resolved');
      invalidateKanban();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.assetId || !formData.title) {
      toast.error('Please fill in all required fields');
      return;
    }
    createRequest.mutate(formData);
  };

  if (isLoading) return <div className="p-4">Loading board...</div>;

  const assets: any[] = Array.isArray(assetsData)
    ? assetsData
    : assetsData?.items ?? assetsData?.data ?? [];

  const renderColumn = (
    title: string,
    items: any[],
    columnType: 'PENDING' | 'APPROVED' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED'
  ) => {
    return (
      <div className="flex w-80 flex-col rounded-2xl bg-card/40 backdrop-blur-xl border border-border/50 shadow-xl shadow-black/5 overflow-hidden shrink-0">
        <div className="p-4 text-sm font-bold tracking-wide border-b border-border/50 bg-muted/40 capitalize flex justify-between items-center">
          {title}
          <span className="bg-background/80 text-foreground text-xs px-2 py-0.5 rounded-full border border-border/50">
            {items?.length || 0}
          </span>
        </div>
        <div className="flex-1 p-3 space-y-3 overflow-y-auto scrollbar-none min-h-[250px]">
          <AnimatePresence>
            {items?.map((item: any, i: number) => {
              const isResolved = columnType === 'RESOLVED';
              const isRejected = columnType === 'REJECTED';
              
              return (
                <motion.div
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 25, delay: i * 0.05 }}
                  key={item.id}
                  className={`rounded-xl p-4 shadow-md transition-all ${
                    isResolved || isRejected
                      ? 'border border-border/20 bg-muted/20 opacity-80'
                      : 'border border-border/50 bg-card hover:border-primary/30 hover:shadow-primary/5'
                  }`}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="text-sm font-bold text-foreground">
                      {item.asset?.assetCode || 'Unknown Asset'}
                    </div>
                    {isResolved && (
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary text-primary">Resolved</Badge>
                    )}
                    {isRejected && (
                      <Badge variant="destructive" className="text-[10px] px-1.5 py-0">Rejected</Badge>
                    )}
                  </div>

                  {item.asset?.description && (
                    <div className="text-xs text-muted-foreground mb-3 font-medium truncate">
                      {item.asset.description}
                    </div>
                  )}

                  <div className="text-sm leading-tight text-foreground font-medium mb-1">
                    {item.title}
                  </div>
                  
                  {item.description && (
                    <div className="text-xs text-muted-foreground mb-3 line-clamp-2">
                      {item.description}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    {columnType === 'PENDING' && (
                      <>
                        <Button
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => decisionMutation.mutate({ id: item.id, status: 'APPROVED' })}
                          disabled={decisionMutation.isPending}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="flex-1 h-7 text-xs"
                          onClick={() => decisionMutation.mutate({ id: item.id, status: 'REJECTED' })}
                          disabled={decisionMutation.isPending}
                        >
                          Reject
                        </Button>
                      </>
                    )}

                    {columnType === 'APPROVED' && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 h-7 text-xs"
                          onClick={() => assignMutation.mutate(item.id)}
                          disabled={assignMutation.isPending}
                        >
                          Assign
                        </Button>
                        <Button
                          size="sm"
                          className="flex-1 h-7 text-xs"
                          onClick={() => startMutation.mutate(item.id)}
                          disabled={startMutation.isPending}
                        >
                          Start
                        </Button>
                      </>
                    )}

                    {columnType === 'IN_PROGRESS' && (
                      <Button
                        size="sm"
                        className="w-full h-7 text-xs"
                        onClick={() => resolveMutation.mutate(item.id)}
                        disabled={resolveMutation.isPending}
                      >
                        Resolve
                      </Button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
          {(!items || items.length === 0) && (
            <div className="h-full flex items-center justify-center text-xs text-muted-foreground/60 italic p-4">
              No tasks
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight">Maintenance Board</h2>
        <Button
          variant={showForm ? 'outline' : 'default'}
          onClick={() => setShowForm((v) => !v)}
        >
          {showForm ? 'Cancel' : '+ New Request'}
        </Button>
      </div>

      <AnimatePresence>
        {showForm && (
          <motion.form
            initial={{ opacity: 0, height: 0, marginBottom: 0 }}
            animate={{ opacity: 1, height: 'auto', marginBottom: 24 }}
            exit={{ opacity: 0, height: 0, marginBottom: 0 }}
            className="overflow-hidden"
            onSubmit={handleSubmit}
          >
            <div className="rounded-xl border border-border bg-card/60 backdrop-blur-sm p-5 shadow-sm space-y-4">
              <h3 className="font-semibold text-sm">Create Maintenance Request</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="maint-asset">Asset *</Label>
                  <Select
                    value={formData.assetId}
                    onValueChange={(v) => setFormData((prev) => ({ ...prev, assetId: v }))}
                  >
                    <SelectTrigger id="maint-asset">
                      <SelectValue placeholder="Select an asset" />
                    </SelectTrigger>
                    <SelectContent>
                      {assets.map((a: any) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.assetCode} — {a.description || a.name || 'No description'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="maint-title">Title *</Label>
                  <Input
                    id="maint-title"
                    placeholder="e.g. Broken screen"
                    value={formData.title}
                    onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="maint-desc">Description</Label>
                  <textarea
                    id="maint-desc"
                    rows={2}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    placeholder="Provide additional details..."
                    value={formData.description}
                    onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setShowForm(false);
                    setFormData({ assetId: '', title: '', description: '' });
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={createRequest.isPending}>
                  {createRequest.isPending ? 'Creating…' : 'Submit'}
                </Button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      <div className="flex-1 overflow-x-auto pb-4">
        <div className="flex h-full min-w-max gap-4 items-start">
          {renderColumn('Pending', kanbanData?.PENDING || [], 'PENDING')}
          {renderColumn('Approved', kanbanData?.APPROVED || [], 'APPROVED')}
          {renderColumn('In Progress', kanbanData?.IN_PROGRESS || [], 'IN_PROGRESS')}
          {renderColumn('Resolved', kanbanData?.RESOLVED || [], 'RESOLVED')}
          {renderColumn('Rejected', kanbanData?.REJECTED || [], 'REJECTED')}
        </div>
      </div>
    </div>
  );
}

