import * as React from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiError } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataGrid, type GridColumn } from '@/components/grid/DataGrid';
import { useGridState, useListQuery } from '@/components/grid/useGrid';
import { AuditHistory } from '@/components/AuditHistory';
import { useMasterOptions } from '@/components/filter/AdvancedFilter';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PhotoUpload } from './PhotoUpload';

interface MasterRow {
  id: string;
  code: string;
  name: string;
  email?: string | null;
  departmentId?: string | null;
  department?: { name: string } | null;
  photoKey?: string | null;
  isActive: boolean;
  version: number;
}

const TITLES: Record<string, string> = {
  departments: 'Departments',
  suppliers: 'Suppliers',
  manufacturers: 'Manufacturers',
  'disposal-reasons': 'Disposal Reasons',
  'inventory-batches': 'Inventory Batches',
  custodians: 'Custodians',
};

/** One config-driven screen serves all six flat masters. */
export function MasterListPage() {
  const { entity = 'departments' } = useParams();
  const title = TITLES[entity] ?? entity;
  const isCustodian = entity === 'custodians';
  const queryClient = useQueryClient();

  const [state, setState] = useGridState({ sortBy: 'code' });
  const { data, isLoading } = useListQuery<MasterRow>(`/masters/${entity}`, state);
  const [editing, setEditing] = React.useState<Partial<MasterRow> | null>(null);
  const { data: departments = [] } = useMasterOptions('departments');

  const save = useMutation({
    mutationFn: async (row: Partial<MasterRow>) => {
      if (row.id) return api.put(`/masters/${entity}/${row.id}`, row);
      return api.post(`/masters/${entity}`, row);
    },
    onSuccess: () => {
      toast.success('Saved');
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: [`/masters/${entity}`] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const columns: GridColumn<MasterRow>[] = [
    { key: 'code', label: entity === 'departments' ? 'Department No' : entity === 'inventory-batches' ? 'Inventory ID' : 'Id' },
    { key: 'name', label: 'Name' },
    ...(isCustodian
      ? ([
          { key: 'email', label: 'Email' },
          { key: 'department', label: 'Department', sortable: false, render: (r) => r.department?.name },
        ] as GridColumn<MasterRow>[])
      : []),
    {
      key: 'isActive',
      label: 'Active',
      render: (r) => <Badge variant={r.isActive ? 'success' : 'muted'}>{r.isActive ? 'Active' : 'Inactive'}</Badge>,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{title}</h1>
      </div>

      <DataGrid
        columns={columns}
        rows={data?.rows ?? []}
        total={data?.total ?? 0}
        state={state}
        onStateChange={setState}
        loading={isLoading}
        onRowClick={(r) => setEditing(r)}
        exportName={entity}
        renderDetail={(r) => <AuditHistory endpoint={`/masters/${entity}/${r.id}/history`} />}
        toolbar={
          <Button size="sm" onClick={() => setEditing({ isActive: true })}>
            <Plus /> Add
          </Button>
        }
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? `Edit ${title}` : `New ${title}`}</DialogTitle>
          </DialogHeader>
          {editing && (
            <Tabs defaultValue="details">
              <TabsList>
                <TabsTrigger value="details">Details</TabsTrigger>
                {editing.id && <TabsTrigger value="history">Audit History</TabsTrigger>}
              </TabsList>
              <TabsContent value="details" className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Code</Label>
                  <Input value={editing.code ?? ''} onChange={(e) => setEditing({ ...editing, code: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Name</Label>
                  <Input value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                </div>
                {isCustodian && (
                  <>
                    <div className="space-y-1.5">
                      <Label>Email</Label>
                      <Input type="email" value={editing.email ?? ''} onChange={(e) => setEditing({ ...editing, email: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Department</Label>
                      <Select
                        value={editing.departmentId ?? undefined}
                        onValueChange={(v) => setEditing({ ...editing, departmentId: v })}
                      >
                        <SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger>
                        <SelectContent>
                          {departments.map((d) => (
                            <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Photo</Label>
                      <PhotoUpload
                        prefix="custodians/photos"
                        value={editing.photoKey ?? null}
                        onChange={(key) => setEditing({ ...editing, photoKey: key })}
                      />
                    </div>
                  </>
                )}
                <div className="flex items-center gap-2">
                  <Switch checked={editing.isActive ?? true} onCheckedChange={(v) => setEditing({ ...editing, isActive: v })} id="active" />
                  <Label htmlFor="active">Active</Label>
                </div>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                  <Button onClick={() => save.mutate(editing)} disabled={save.isPending}>
                    {save.isPending ? 'Saving…' : 'Save'}
                  </Button>
                </DialogFooter>
              </TabsContent>
              {editing.id && (
                <TabsContent value="history">
                  <AuditHistory endpoint={`/masters/${entity}/${editing.id}/history`} />
                </TabsContent>
              )}
            </Tabs>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
