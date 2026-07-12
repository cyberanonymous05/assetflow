import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, apiError } from '@/lib/api';
import { toast } from 'sonner';

export function SetupPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = React.useState('departments');
  const [isAdding, setIsAdding] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newCode, setNewCode] = React.useState('');

  const { data: deptData } = useQuery({
    queryKey: ['masters', 'departments'],
    queryFn: async () => (await api.get('/masters/departments')).data,
  });

  const { data: catData } = useQuery({
    queryKey: ['categories', 'tree'],
    queryFn: async () => (await api.get('/categories/tree')).data,
  });

  const { data: empData } = useQuery({
    queryKey: ['masters', 'custodians'],
    queryFn: async () => (await api.get('/masters/custodians')).data,
  });

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await api.get('/users')).data,
  });

  const createMaster = useMutation({
    mutationFn: async () => {
      const payload = { code: newCode, name: newName, isActive: true };
      if (activeTab === 'departments') return api.post('/masters/departments', payload);
      if (activeTab === 'categories') return api.post('/categories', { ...payload, parentId: null });
      if (activeTab === 'employee') return api.post('/masters/custodians', { ...payload, email: `${newCode}@example.com` });
    },
    onSuccess: () => {
      toast.success('Successfully added!');
      queryClient.invalidateQueries({ queryKey: ['masters'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setIsAdding(false);
      setNewName('');
      setNewCode('');
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="flex items-center justify-between mb-6">
            <TabsList className="bg-transparent space-x-2">
              <TabsTrigger value="departments" className="rounded-full border border-border data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary px-6">Departments</TabsTrigger>
              <TabsTrigger value="categories" className="rounded-full border border-border data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary px-6">Categories</TabsTrigger>
              <TabsTrigger value="employee" className="rounded-full border border-border data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary px-6">Employee</TabsTrigger>
            </TabsList>
            <Button variant="outline" className="rounded-full border-primary text-primary hover:bg-primary hover:text-primary-foreground px-6" onClick={() => setIsAdding(true)}>
              + Add
            </Button>
          </div>

          {isAdding && (
            <div className="mb-6 p-4 border border-border rounded-xl bg-card flex gap-4 items-end">
              <div>
                <Label>Code</Label>
                <Input value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="e.g. D01" />
              </div>
              <div>
                <Label>Name</Label>
                <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Sales" />
              </div>
              <Button onClick={() => createMaster.mutate()} disabled={createMaster.isPending || !newCode || !newName}>
                Save
              </Button>
              <Button variant="ghost" onClick={() => setIsAdding(false)}>Cancel</Button>
            </div>
          )}

          <TabsContent value="departments" className="mt-0 outline-none">
            <div className="rounded-xl border border-border overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/30 text-muted-foreground border-b border-border">
                  <tr>
                    <th className="py-3 px-4 font-medium">Department</th>
                    <th className="py-3 px-4 font-medium">Head</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {deptData?.rows?.map((dept: any) => (
                    <tr key={dept.id}>
                      <td className="py-3 px-4">
                        <div className="font-medium">{dept.name}</div>
                        <div className="text-xs text-muted-foreground">{dept.code}</div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          className="bg-transparent border border-border rounded px-2 py-1 text-sm"
                          value={dept.headId || ''}
                          onChange={(e) => {
                            api.put(`/masters/departments/${dept.id}`, { ...dept, headId: e.target.value || null })
                              .then(() => {
                                queryClient.invalidateQueries({ queryKey: ['masters', 'departments'] });
                                toast.success('Department updated');
                              })
                              .catch((err) => toast.error(apiError(err)));
                          }}
                        >
                          <option value="">-- None --</option>
                          {usersData?.rows?.map((u: any) => (
                            <option key={u.id} value={u.id}>{u.fullName}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          onClick={() => {
                            api.put(`/masters/departments/${dept.id}`, { ...dept, isActive: !dept.isActive })
                              .then(() => queryClient.invalidateQueries({ queryKey: ['masters', 'departments'] }));
                          }}
                          className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs ${dept.isActive ? 'border-primary text-primary' : 'border-muted-foreground text-muted-foreground'}`}
                        >
                          {dept.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {deptData?.rows?.length === 0 && (
                    <tr><td colSpan={3} className="py-8 text-center text-muted-foreground">No departments configured</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            
            <div className="mt-6 border-t border-border pt-4">
              <p className="text-sm text-muted-foreground">Editing a department here also drives the picklist in Screen 4 & 5</p>
            </div>
          </TabsContent>
          
          <TabsContent value="categories" className="mt-0 outline-none">
            <div className="rounded-xl border border-border p-6 overflow-hidden bg-card">
              <h3 className="font-semibold mb-4">Asset Categories</h3>
              <ul className="space-y-2">
                {catData?.map((cat: any) => (
                  <li key={cat.id} className="text-sm border-b border-border pb-2">
                    <span className="font-medium">{cat.name}</span> <span className="text-muted-foreground text-xs ml-2">({cat.code})</span>
                  </li>
                ))}
                {catData?.length === 0 && <p className="text-sm text-muted-foreground">No categories configured</p>}
              </ul>
            </div>
          </TabsContent>

          <TabsContent value="employee" className="mt-0 outline-none">
            <div className="rounded-xl border border-border p-6 overflow-hidden bg-card">
              <h3 className="font-semibold mb-4">Employee Directory (Custodians)</h3>
              <ul className="space-y-2">
                {empData?.rows?.map((emp: any) => (
                  <li key={emp.id} className="text-sm border-b border-border pb-2">
                    <span className="font-medium">{emp.name}</span> <span className="text-muted-foreground text-xs ml-2">({emp.code}) - {emp.email}</span>
                  </li>
                ))}
                {empData?.rows?.length === 0 && <p className="text-sm text-muted-foreground">No employees configured</p>}
              </ul>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
