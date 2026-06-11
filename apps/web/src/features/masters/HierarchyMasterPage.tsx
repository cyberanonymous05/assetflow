import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { HierarchyNode } from '@smart-assets/shared';
import { CATEGORY_LEVELS, LOCATION_LEVELS } from '@smart-assets/shared';
import { api, apiError } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useHierarchyTree } from '@/components/hierarchy/HierarchyPicker';
import { AuditHistory } from '@/components/AuditHistory';
import { cn } from '@/lib/utils';

interface EditState {
  id?: string;
  parentId: string | null;
  parentName?: string;
  level: number;
  code: string;
  name: string;
  assetLife?: number | null;
  geoLat?: number | null;
  geoLng?: number | null;
  isActive: boolean;
  version?: number;
}

/** Tree editor for the Category (4-level) and Location (5-level) masters. */
export function HierarchyMasterPage({ kind }: { kind: 'category' | 'location' }) {
  const queryClient = useQueryClient();
  const endpoint = kind === 'category' ? '/categories' : '/locations';
  const levels = kind === 'category' ? CATEGORY_LEVELS : LOCATION_LEVELS;
  const { data: tree = [], isLoading } = useHierarchyTree(kind);
  const [editing, setEditing] = React.useState<EditState | null>(null);
  const [historyFor, setHistoryFor] = React.useState<HierarchyNode | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: [kind, 'tree'] });

  const save = useMutation({
    mutationFn: async (e: EditState) => {
      const payload = {
        code: e.code,
        name: e.name,
        parentId: e.parentId,
        isActive: e.isActive,
        version: e.version,
        ...(kind === 'category' ? { assetLife: e.assetLife ?? null } : {}),
        ...(kind === 'location' ? { geoLat: e.geoLat ?? null, geoLng: e.geoLng ?? null } : {}),
      };
      if (e.id) return api.put(`${endpoint}/${e.id}`, payload);
      return api.post(endpoint, payload);
    },
    onSuccess: () => {
      toast.success('Saved');
      setEditing(null);
      invalidate();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const deactivate = useMutation({
    mutationFn: async (id: string) => api.delete(`${endpoint}/${id}`),
    onSuccess: () => {
      toast.success('Node and its children deactivated');
      invalidate();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{kind === 'category' ? 'Categories' : 'Locations'}</h1>
        <Button
          size="sm"
          onClick={() => setEditing({ parentId: null, level: 0, code: '', name: '', isActive: true })}
        >
          <Plus /> Add {levels[0]}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {levels.join(' → ')}{kind === 'category' ? ' — each level carries an Asset Life default.' : ' — rooms hold assets; sites can carry map coordinates.'}
      </p>

      <Card>
        <CardContent className="p-3">
          {isLoading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
          {!isLoading && tree.length === 0 && <p className="p-4 text-sm text-muted-foreground">No nodes yet.</p>}
          <ul role="tree">
            {tree.map((n) => (
              <TreeNode
                key={n.id}
                node={n}
                levels={levels}
                kind={kind}
                onAddChild={(parent) =>
                  setEditing({ parentId: parent.id, parentName: parent.name, level: parent.level + 1, code: '', name: '', isActive: true })
                }
                onEdit={(node) =>
                  setEditing({
                    id: node.id, parentId: node.parentId, level: node.level, code: node.code,
                    name: node.name, assetLife: node.assetLife, geoLat: node.geoLat, geoLng: node.geoLng,
                    isActive: node.isActive, version: (node as any).version,
                  })
                }
                onDeactivate={(node) => deactivate.mutate(node.id)}
                onHistory={setHistoryFor}
              />
            ))}
          </ul>
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? `Edit ${levels[editing.level]}` : `New ${levels[editing?.level ?? 0]}`}
              {editing?.parentName && <span className="ml-1 text-sm font-normal text-muted-foreground">under {editing.parentName}</span>}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>Id / Code</Label>
                <Input value={editing.code} onChange={(e) => setEditing({ ...editing, code: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Name</Label>
                <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </div>
              {kind === 'category' && (
                <div className="space-y-1.5">
                  <Label>Asset Life (years)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editing.assetLife ?? ''}
                    onChange={(e) => setEditing({ ...editing, assetLife: e.target.value === '' ? null : Number(e.target.value) })}
                  />
                </div>
              )}
              {kind === 'location' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Latitude (map view)</Label>
                    <Input type="number" step="0.0001" value={editing.geoLat ?? ''} onChange={(e) => setEditing({ ...editing, geoLat: e.target.value === '' ? null : Number(e.target.value) })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Longitude</Label>
                    <Input type="number" step="0.0001" value={editing.geoLng ?? ''} onChange={(e) => setEditing({ ...editing, geoLng: e.target.value === '' ? null : Number(e.target.value) })} />
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Switch checked={editing.isActive} onCheckedChange={(v) => setEditing({ ...editing, isActive: v })} id="h-active" />
                <Label htmlFor="h-active">Active</Label>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                <Button onClick={() => save.mutate(editing)} disabled={save.isPending || !editing.code || !editing.name}>
                  {save.isPending ? 'Saving…' : 'Save'}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!historyFor} onOpenChange={(o) => !o && setHistoryFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>History — {historyFor?.name}</DialogTitle>
          </DialogHeader>
          {historyFor && <AuditHistory endpoint={`${endpoint}/${historyFor.id}/history`} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TreeNode({
  node,
  levels,
  kind,
  onAddChild,
  onEdit,
  onDeactivate,
  onHistory,
}: {
  node: HierarchyNode;
  levels: readonly string[];
  kind: 'category' | 'location';
  onAddChild: (n: HierarchyNode) => void;
  onEdit: (n: HierarchyNode) => void;
  onDeactivate: (n: HierarchyNode) => void;
  onHistory: (n: HierarchyNode) => void;
}) {
  const [open, setOpen] = React.useState(node.level < 1);
  const hasChildren = (node.children?.length ?? 0) > 0;
  const isLeafLevel = node.level >= levels.length - 1;

  return (
    <li role="treeitem" aria-expanded={hasChildren ? open : undefined}>
      <div className="group flex items-center gap-1 rounded-md px-1 py-1 hover:bg-secondary/60" style={{ paddingLeft: node.level * 18 }}>
        <button
          type="button"
          className={cn('h-4 w-4', !hasChildren && 'invisible')}
          onClick={() => setOpen(!open)}
          aria-label={open ? 'Collapse' : 'Expand'}
        >
          <ChevronRight className={cn('h-4 w-4 transition-transform', open && 'rotate-90')} />
        </button>
        <span className="font-mono text-[11px] text-muted-foreground">{node.code}</span>
        <span className="text-sm">{node.name}</span>
        <Badge variant="muted" className="ml-1 text-[10px]">{levels[node.level]}</Badge>
        {kind === 'category' && node.assetLife != null && (
          <span className="text-[11px] text-muted-foreground">life {node.assetLife}y</span>
        )}
        <span className="ml-auto hidden items-center gap-0.5 group-hover:flex">
          {!isLeafLevel && (
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onAddChild(node)} aria-label={`Add child to ${node.name}`}>
              <Plus className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onEdit(node)} aria-label={`Edit ${node.name}`}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onHistory(node)} aria-label={`History of ${node.name}`}>
            <span className="text-[10px] font-bold">H</span>
          </Button>
          <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => onDeactivate(node)} aria-label={`Deactivate ${node.name}`}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </span>
      </div>
      {open && hasChildren && (
        <ul role="group">
          {node.children!.map((c) => (
            <TreeNode key={c.id} node={c} levels={levels} kind={kind} onAddChild={onAddChild} onEdit={onEdit} onDeactivate={onDeactivate} onHistory={onHistory} />
          ))}
        </ul>
      )}
    </li>
  );
}
