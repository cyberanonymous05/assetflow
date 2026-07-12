import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, apiError } from '@/lib/api';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { motion, AnimatePresence } from 'framer-motion';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

export function AuditPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = React.useState(false);
  const [formData, setFormData] = React.useState({
    name: '',
    startDate: '',
    endDate: '',
  });

  const { data: cycles, isLoading } = useQuery({
    queryKey: ['audit-cycles'],
    queryFn: async () => {
      const res = await api.get('/audit-cycles');
      return Array.isArray(res.data) ? res.data : res.data?.items ?? [];
    },
  });

  const createCycle = useMutation({
    mutationFn: async (payload: any) =>
      api.post('/audit-cycles', { ...payload, scopeType: 'ALL' }),
    onSuccess: () => {
      toast.success('Audit cycle created');
      queryClient.invalidateQueries({ queryKey: ['audit-cycles'] });
      setShowForm(false);
      setFormData({ name: '', startDate: '', endDate: '' });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.startDate || !formData.endDate) {
      toast.error('Please fill in all fields');
      return;
    }
    createCycle.mutate(formData);
  };

  if (isLoading) return <div className="p-4">Loading audit cycles...</div>;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight">Audit Cycles</h2>
        <Button
          variant={showForm ? 'outline' : 'default'}
          onClick={() => setShowForm((v) => !v)}
        >
          {showForm ? 'Cancel' : '+ New Cycle'}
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
            <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
              <h3 className="font-semibold text-sm">Create Audit Cycle</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cycle-name">Cycle Name *</Label>
                  <Input
                    id="cycle-name"
                    placeholder="e.g. Q3 Comprehensive Audit"
                    value={formData.name}
                    onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="start-date">Start Date *</Label>
                  <Input
                    id="start-date"
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => setFormData((prev) => ({ ...prev, startDate: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="end-date">End Date *</Label>
                  <Input
                    id="end-date"
                    type="date"
                    value={formData.endDate}
                    onChange={(e) => setFormData((prev) => ({ ...prev, endDate: e.target.value }))}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setShowForm(false);
                    setFormData({ name: '', startDate: '', endDate: '' });
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={createCycle.isPending}>
                  {createCycle.isPending ? 'Creating…' : 'Create'}
                </Button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {cycles?.map((cycle: any) => (
          <Card key={cycle.id} className="shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-start">
                <CardTitle className="text-lg font-semibold">{cycle.name}</CardTitle>
                <Badge variant={cycle.status === 'COMPLETED' ? 'outline' : 'default'} className="uppercase text-[10px]">
                  {cycle.status || 'ACTIVE'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm text-muted-foreground">
                <div className="flex justify-between">
                  <span>Start Date:</span>
                  <span className="font-medium text-foreground">
                    {new Date(cycle.startDate).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>End Date:</span>
                  <span className="font-medium text-foreground">
                    {new Date(cycle.endDate).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Scope:</span>
                  <span className="font-medium text-foreground">{cycle.scopeType || 'ALL'}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
        {(!cycles || cycles.length === 0) && (
          <div className="col-span-full py-12 text-center text-muted-foreground bg-muted/20 rounded-xl border border-border border-dashed">
            No audit cycles found. Create one to get started.
          </div>
        )}
      </div>
    </div>
  );
}
