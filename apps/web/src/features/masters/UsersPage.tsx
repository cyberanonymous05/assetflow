import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiError } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataGrid, type GridColumn } from '@/components/grid/DataGrid';
import { useGridState, useListQuery } from '@/components/grid/useGrid';
import { AuditHistory } from '@/components/AuditHistory';
import { useMasterOptions } from '@/components/filter/AdvancedFilter';
import { PhotoUpload } from './PhotoUpload';

interface UserRow {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  designation?: string | null;
  userType: string;
  approveLevel: number;
  userGroupId: string;
  userGroup?: { name: string };
  departmentId?: string | null;
  custodianId?: string | null;
  photoKey?: string | null;
  canModify: boolean;
  canDelete: boolean;
  isActive: boolean;
  version: number;
  password?: string;
  role: string;
}

export function UsersPage() {
  const queryClient = useQueryClient();
  const [state, setState] = useGridState({ sortBy: 'userId' });
  const { data, isLoading } = useListQuery<UserRow>('/users', state);
  const [editing, setEditing] = React.useState<Partial<UserRow> | null>(null);

  const { data: groups = [] } = useQuery({
    queryKey: ['user-groups', 'options'],
    queryFn: async () => (await api.get('/user-groups/options')).data,
  });
  const { data: departments = [] } = useMasterOptions('departments');
  const { data: custodians = [] } = useMasterOptions('custodians');

  const save = useMutation({
    mutationFn: async (row: Partial<UserRow>) => {
      const payload = { ...row, password: row.password || undefined };
      if (row.id) return api.put(`/users/${row.id}`, payload);
      return api.post('/users', payload);
    },
    onSuccess: () => {
      toast.success('User saved');
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['/users'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const columns: GridColumn<UserRow>[] = [
    { key: 'userId', label: 'User ID' },
    { key: 'fullName', label: 'Full Name' },
    { key: 'email', label: 'Email' },
    { key: 'designation', label: 'Designation' },
    { key: 'userGroup', label: 'User Group', sortable: false, render: (r) => r.userGroup?.name },
    { key: 'userType', label: 'System Type' },
    { key: 'role', label: 'App Role' },
    { key: 'approveLevel', label: 'Approve Level' },
    {
      key: 'isActive',
      label: 'Active',
      render: (r) => <Badge variant={r.isActive ? 'success' : 'muted'}>{r.isActive ? 'Active' : 'Inactive'}</Badge>,
    },
  ];

  const set = (patch: Partial<UserRow>) => setEditing((e) => ({ ...e, ...patch }));

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Users</h1>
      <DataGrid
        columns={columns}
        rows={data?.rows ?? []}
        total={data?.total ?? 0}
        state={state}
        onStateChange={setState}
        loading={isLoading}
        onRowClick={(r) => setEditing(r)}
        exportName="users"
        renderDetail={(r) => <AuditHistory endpoint={`/users/${r.id}/history`} />}
        toolbar={
          <Button size="sm" onClick={() => setEditing({ isActive: true, canModify: true, userType: 'USER', role: 'EMPLOYEE', approveLevel: 0 })}>
            <Plus /> Add User
          </Button>
        }
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing?.id ? `Edit ${editing.userId}` : 'New User'}</DialogTitle>
          </DialogHeader>
          {editing && (
            <Tabs defaultValue="details">
              <TabsList>
                <TabsTrigger value="details">Details</TabsTrigger>
                {editing.id && <TabsTrigger value="history">Audit History</TabsTrigger>}
              </TabsList>
              <TabsContent value="details" className="space-y-3">
                <div className="flex justify-center">
                  <PhotoUpload prefix="users/photos" value={editing.photoKey ?? null} onChange={(key) => set({ photoKey: key })} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="User ID">
                    <Input value={editing.userId ?? ''} onChange={(e) => set({ userId: e.target.value })} />
                  </Field>
                  <Field label={editing.id ? 'Password (leave blank to keep)' : 'Password'}>
                    <Input type="password" value={editing.password ?? ''} onChange={(e) => set({ password: e.target.value })} autoComplete="new-password" />
                  </Field>
                  <Field label="Full Name">
                    <Input value={editing.fullName ?? ''} onChange={(e) => set({ fullName: e.target.value })} />
                  </Field>
                  <Field label="Email">
                    <Input type="email" value={editing.email ?? ''} onChange={(e) => set({ email: e.target.value })} />
                  </Field>
                  <Field label="Designation">
                    <Input value={editing.designation ?? ''} onChange={(e) => set({ designation: e.target.value })} />
                  </Field>
                  <Field label="User Group">
                    <Select value={editing.userGroupId ?? undefined} onValueChange={(v) => set({ userGroupId: v })}>
                      <SelectTrigger><SelectValue placeholder="Select group" /></SelectTrigger>
                      <SelectContent>
                        {groups.map((g: any) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Department">
                    <Select value={editing.departmentId ?? undefined} onValueChange={(v) => set({ departmentId: v })}>
                      <SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger>
                      <SelectContent>
                        {departments.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Custodian">
                    <Select value={editing.custodianId ?? undefined} onValueChange={(v) => set({ custodianId: v })}>
                      <SelectTrigger><SelectValue placeholder="Select custodian" /></SelectTrigger>
                      <SelectContent>
                        {custodians.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="System Type">
                    <Select value={editing.userType ?? 'USER'} onValueChange={(v) => set({ userType: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="USER">USER</SelectItem>
                        <SelectItem value="ADMIN">ADMIN</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="App Role">
                    <Select value={editing.role ?? 'EMPLOYEE'} onValueChange={(v) => set({ role: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ADMIN">Admin</SelectItem>
                        <SelectItem value="ASSET_MANAGER">Asset Manager</SelectItem>
                        <SelectItem value="DEPT_HEAD">Department Head</SelectItem>
                        <SelectItem value="EMPLOYEE">Employee</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Approve Level (0–9)">
                    <Input
                      type="number"
                      min={0}
                      max={9}
                      value={editing.approveLevel ?? 0}
                      onChange={(e) => set({ approveLevel: Number(e.target.value) })}
                    />
                  </Field>
                </div>
                <div className="flex flex-wrap gap-6">
                  <Toggle label="Can Modify" checked={editing.canModify ?? true} onChange={(v) => set({ canModify: v })} />
                  <Toggle label="Can Delete" checked={editing.canDelete ?? false} onChange={(v) => set({ canDelete: v })} />
                  <Toggle label="Active" checked={editing.isActive ?? true} onChange={(v) => set({ isActive: v })} />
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
                  <AuditHistory endpoint={`/users/${editing.id}/history`} />
                </TabsContent>
              )}
            </Tabs>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Switch checked={checked} onCheckedChange={onChange} id={label} />
      <Label htmlFor={label}>{label}</Label>
    </div>
  );
}
