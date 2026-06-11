import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import type { HierarchyNode } from '@smart-assets/shared';
import { CATEGORY_LEVELS, LOCATION_LEVELS } from '@smart-assets/shared';
import { api } from '@/lib/api';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function useHierarchyTree(kind: 'category' | 'location') {
  return useQuery({
    queryKey: [kind, 'tree'],
    queryFn: async () => {
      const { data } = await api.get(`/${kind === 'category' ? 'categories' : 'locations'}/tree`);
      return data as HierarchyNode[];
    },
    staleTime: 60_000,
  });
}

interface HierarchyPickerProps {
  kind: 'category' | 'location';
  /** id of the deepest selected node (any level) */
  value: string | null;
  onChange: (id: string | null, node?: HierarchyNode) => void;
  /** require selection down to the leaf level (forms) vs any level (filters) */
  requireLeaf?: boolean;
  disabled?: boolean;
}

/**
 * Cascading selector across the full Category (4) / Location (5) hierarchy.
 * Renders one select per level; choosing a node reveals its children.
 */
export function HierarchyPicker({ kind, value, onChange, requireLeaf, disabled }: HierarchyPickerProps) {
  const { data: tree = [] } = useHierarchyTree(kind);
  const levels = kind === 'category' ? CATEGORY_LEVELS : LOCATION_LEVELS;

  // resolve the selected chain from the tree
  const chain = React.useMemo(() => {
    if (!value) return [] as HierarchyNode[];
    const path: HierarchyNode[] = [];
    const walk = (nodes: HierarchyNode[], trail: HierarchyNode[]): boolean => {
      for (const n of nodes) {
        const next = [...trail, n];
        if (n.id === value) {
          path.push(...next);
          return true;
        }
        if (n.children?.length && walk(n.children, next)) return true;
      }
      return false;
    };
    walk(tree, []);
    return path;
  }, [tree, value]);

  const optionsAt = (level: number): HierarchyNode[] => {
    if (level === 0) return tree;
    const parent = chain[level - 1];
    return parent?.children ?? [];
  };

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {levels.map((label, level) => {
        const options = optionsAt(level);
        const selected = chain[level]?.id ?? '';
        if (level > chain.length) return null; // hide levels below the gap
        if (level > 0 && !chain[level - 1]) return null;
        return (
          <div key={label} className="space-y-1">
            <Label className="text-xs text-muted-foreground">
              {label}
              {requireLeaf && level === levels.length - 1 && ' *'}
            </Label>
            <Select
              disabled={disabled || options.length === 0}
              value={selected || undefined}
              onValueChange={(id) => {
                const node = options.find((o) => o.id === id);
                onChange(id, node);
              }}
            >
              <SelectTrigger aria-label={label}>
                <SelectValue placeholder={options.length ? `Select ${label.toLowerCase()}` : '—'} />
              </SelectTrigger>
              <SelectContent>
                {options.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.name} ({o.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        );
      })}
    </div>
  );
}
