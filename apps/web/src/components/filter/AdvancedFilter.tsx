import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal } from 'lucide-react';
import type { AdvancedFilter as AdvancedFilterValue } from '@smart-assets/shared';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { HierarchyPicker } from '@/components/hierarchy/HierarchyPicker';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function useMasterOptions(entity: string) {
  return useQuery({
    queryKey: ['masters', entity, 'options'],
    queryFn: async () => {
      const { data } = await api.get(`/masters/${entity}/options`);
      return data as { id: string; code: string; name: string }[];
    },
    staleTime: 60_000,
  });
}

interface AdvancedFilterProps {
  value: AdvancedFilterValue;
  onChange: (v: AdvancedFilterValue) => void;
}

/** Reusable Advanced Filter popup: Asset Code, 4-level Category, 5-level Location,
 *  Department, Custodian (+ date ranges), with Clear All / Search. */
export function AdvancedFilterButton({ value, onChange }: AdvancedFilterProps) {
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<AdvancedFilterValue>(value);
  const { data: departments = [] } = useMasterOptions('departments');
  const { data: custodians = [] } = useMasterOptions('custodians');
  const { data: suppliers = [] } = useMasterOptions('suppliers');

  React.useEffect(() => setDraft(value), [value, open]);

  const activeCount = Object.values(value).filter((v) =>
    Array.isArray(v) ? v.length > 0 : Boolean(v),
  ).length;

  const set = (patch: Partial<AdvancedFilterValue>) => setDraft((d) => ({ ...d, ...patch }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <SlidersHorizontal />
          Advanced Filter
          {activeCount > 0 && (
            <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">{activeCount}</span>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Advanced Filter</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Asset Code / Barcode</Label>
              <Input
                value={draft.assetCode ?? ''}
                onChange={(e) => set({ assetCode: e.target.value || undefined })}
                placeholder="AST-00001"
              />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Input
                value={draft.description ?? ''}
                onChange={(e) => set({ description: e.target.value || undefined })}
              />
            </div>
          </div>

          <div>
            <Label className="mb-1 block">Category (any level)</Label>
            <HierarchyPicker
              kind="category"
              value={draft.categoryIds?.[0] ?? null}
              onChange={(id) => set({ categoryIds: id ? [id] : undefined })}
            />
          </div>

          <div>
            <Label className="mb-1 block">Location (any level)</Label>
            <HierarchyPicker
              kind="location"
              value={draft.locationIds?.[0] ?? null}
              onChange={(id) => set({ locationIds: id ? [id] : undefined })}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <OptionSelect label="Department" options={departments} value={draft.departmentIds?.[0]} onChange={(id) => set({ departmentIds: id ? [id] : undefined })} />
            <OptionSelect label="Custodian" options={custodians} value={draft.custodianIds?.[0]} onChange={(id) => set({ custodianIds: id ? [id] : undefined })} />
            <OptionSelect label="Supplier" options={suppliers} value={draft.supplierIds?.[0]} onChange={(id) => set({ supplierIds: id ? [id] : undefined })} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <DateRange label="Create Date" from={draft.createdFrom} to={draft.createdTo} onChange={(from, to) => set({ createdFrom: from, createdTo: to })} />
            <DateRange label="Capitalisation Date" from={draft.capitalisedFrom} to={draft.capitalisedTo} onChange={(from, to) => set({ capitalisedFrom: from, capitalisedTo: to })} />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => {
              setDraft({});
              onChange({});
              setOpen(false);
            }}
          >
            Clear All
          </Button>
          <Button
            onClick={() => {
              onChange(draft);
              setOpen(false);
            }}
          >
            Search
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function OptionSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: string; name: string }[];
  value?: string | null;
  onChange: (id: string | undefined) => void;
}) {
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <Select value={value ?? undefined} onValueChange={(v) => onChange(v === '__all__' ? undefined : v)}>
        <SelectTrigger aria-label={label}>
          <SelectValue placeholder="Any" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">Any</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function DateRange({
  label,
  from,
  to,
  onChange,
}: {
  label: string;
  from?: string;
  to?: string;
  onChange: (from?: string, to?: string) => void;
}) {
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <Input type="date" value={from ?? ''} onChange={(e) => onChange(e.target.value || undefined, to)} aria-label={`${label} from`} />
        <span className="text-muted-foreground">→</span>
        <Input type="date" value={to ?? ''} onChange={(e) => onChange(from, e.target.value || undefined)} aria-label={`${label} to`} />
      </div>
    </div>
  );
}
