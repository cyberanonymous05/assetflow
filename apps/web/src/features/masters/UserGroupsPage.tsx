import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { MENU_KEYS, REPORT_KEYS, type PermissionEntry } from '@smart-assets/shared';
import { api, apiError } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DataGrid, type GridColumn } from '@/components/grid/DataGrid';
import { useGridState, useListQuery } from '@/components/grid/useGrid';
import { useHierarchyTree } from '@/components/hierarchy/HierarchyPicker';

interface GroupRow {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  version: number;
  _count?: { users: number };
}

type Matrix = Map<string, PermissionEntry>;
const keyOf = (t: string, k: string) => `${t}:${k}`;

/** Full legacy-style permission matrix: per menu, per category, per location, per report. */
export function UserGroupsPage() {
  const queryClient = useQueryClient();
  const [state, setState] = useGridState({ sortBy: 'name' });
  const { data, isLoading } = useListQuery<GroupRow>('/user-groups', state);
  const [editing, setEditing] = React.useState<Partial<GroupRow> | null>(null);
  const [matrix, setMatrix] = React.useState<Matrix>(new Map());

  const { data: categories = [] } = useHierarchyTree('category');
  const { data: locations = [] } = useHierarchyTree('location');

  useQuery({
    queryKey: ['user-group', editing?.id],
    enabled: !!editing?.id,
    queryFn: async () => {
      const { data } = await api.get(`/user-groups/${editing!.id}`);
      const m: Matrix = new Map();
      for (const p of data.permissions) m.set(keyOf(p.resourceType, p.resourceKey), p);
      setMatrix(m);
      setEditing((e) => ({ ...e, version: data.version }));
      return data;
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: editing!.name,
        description: editing!.description ?? null,
        isActive: editing!.isActive ?? true,
        version: editing!.version,
        permissions: [...matrix.values()].filter((p) => p.canView || p.canEdit || p.canApprove),
      };
      if (editing!.id) return api.put(`/user-groups/${editing!.id}`, payload);
      return api.post('/user-groups', payload);
    },
    onSuccess: () => {
      toast.success('Group saved');
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['/user-groups'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  function getEntry(t: PermissionEntry['resourceType'], k: string): PermissionEntry {
    return matrix.get(keyOf(t, k)) ?? { resourceType: t, resourceKey: k, canView: false, canEdit: false, canApprove: false };
  }

  function setEntry(t: PermissionEntry['resourceType'], k: string, patch: Partial<PermissionEntry>) {
    const next = new Map(matrix);
    next.set(keyOf(t, k), { ...getEntry(t, k), ...patch });
    setMatrix(next);
  }

  const flatten = (nodes: any[], depth = 0): { id: string; label: string }[] =>
    nodes.flatMap((n) => [
      { id: n.id, label: `${'  '.repeat(depth)}${n.name}` },
      ...flatten(n.children ?? [], depth + 1),
    ]);

  const columns: GridColumn<GroupRow>[] = [
    { key: 'name', label: 'Group Name' },
    { key: 'description', label: 'Description' },
    { key: '_count', label: 'Users', sortable: false, render: (r) => r._count?.users ?? 0 },
    { key: 'isActive', label: 'Active', render: (r) => <Badge variant={r.isActive ? 'success' : 'muted'}>{r.isActive ? 'Active' : 'Inactive'}</Badge> },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">User Groups</h1>
      <DataGrid
        columns={columns}
        rows={data?.rows ?? []}
        total={data?.total ?? 0}
        state={state}
        onStateChange={setState}
        loading={isLoading}
        onRowClick={(r) => { setMatrix(new Map()); setEditing(r); }}
        exportName="user-groups"
        toolbar={
          <Button size="sm" onClick={() => { setMatrix(new Map()); setEditing({ isActive: true }); }}>
            <Plus /> Add Group
          </Button>
        }
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editing?.id ? `Edit ${editing.name}` : 'New User Group'}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Name</Label>
                  <Input value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Description</Label>
                  <Input value={editing.description ?? ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={editing.isActive ?? true} onCheckedChange={(v) => setEditing({ ...editing, isActive: v })} id="g-active" />
                <Label htmlFor="g-active">Active</Label>
              </div>

              <Tabs defaultValue="menus">
                <TabsList>
                  <TabsTrigger value="menus">Menus</TabsTrigger>
                  <TabsTrigger value="categories">Categories</TabsTrigger>
                  <TabsTrigger value="locations">Locations</TabsTrigger>
                  <TabsTrigger value="reports">Reports</TabsTrigger>
                </TabsList>

                <TabsContent value="menus">
                  <PermissionTable
                    rows={MENU_KEYS.map((k) => ({ id: k, label: k }))}
                    cols={['canView', 'canEdit', 'canApprove']}
                    get={(k) => getEntry('MENU', k)}
                    set={(k, p) => setEntry('MENU', k, p)}
                  />
                </TabsContent>
                <TabsContent value="categories">
                  <PermissionTable
                    rows={flatten(categories)}
                    cols={['canView', 'canEdit']}
                    get={(k) => getEntry('CATEGORY', k)}
                    set={(k, p) => setEntry('CATEGORY', k, p)}
                  />
                </TabsContent>
                <TabsContent value="locations">
                  <PermissionTable
                    rows={flatten(locations)}
                    cols={['canView', 'canEdit']}
                    get={(k) => getEntry('LOCATION', k)}
                    set={(k, p) => setEntry('LOCATION', k, p)}
                  />
                </TabsContent>
                <TabsContent value="reports">
                  <PermissionTable
                    rows={REPORT_KEYS.map((k) => ({ id: k, label: k }))}
                    cols={['canView']}
                    get={(k) => getEntry('REPORT', k)}
                    set={(k, p) => setEntry('REPORT', k, p)}
                  />
                </TabsContent>
              </Tabs>

              <DialogFooter>
                <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                <Button onClick={() => save.mutate()} disabled={save.isPending}>
                  {save.isPending ? 'Saving…' : 'Save'}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const COL_LABELS: Record<string, string> = { canView: 'View', canEdit: 'Edit', canApprove: 'Approve' };

function PermissionTable({
  rows,
  cols,
  get,
  set,
}: {
  rows: { id: string; label: string }[];
  cols: ('canView' | 'canEdit' | 'canApprove')[];
  get: (key: string) => PermissionEntry;
  set: (key: string, patch: Partial<PermissionEntry>) => void;
}) {
  const allChecked = (c: string) => rows.every((r) => (get(r.id) as any)[c]);
  return (
    <div className="max-h-80 overflow-y-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Resource</TableHead>
            {cols.map((c) => (
              <TableHead key={c} className="w-20 text-center">
                <label className="flex items-center justify-center gap-1">
                  <Checkbox
                    checked={allChecked(c)}
                    onCheckedChange={(v) => rows.forEach((r) => set(r.id, { [c]: !!v } as any))}
                    aria-label={`Toggle all ${COL_LABELS[c]}`}
                  />
                  {COL_LABELS[c]}
                </label>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const entry = get(r.id);
            return (
              <TableRow key={r.id}>
                <TableCell className="whitespace-pre font-mono text-xs">{r.label}</TableCell>
                {cols.map((c) => (
                  <TableCell key={c} className="text-center">
                    <Checkbox
                      checked={(entry as any)[c]}
                      onCheckedChange={(v) => set(r.id, { [c]: !!v } as any)}
                      aria-label={`${COL_LABELS[c]} ${r.label}`}
                    />
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
