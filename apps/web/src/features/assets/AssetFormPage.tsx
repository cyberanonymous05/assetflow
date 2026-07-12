import * as React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, FileUp, X } from 'lucide-react';
import { toast } from 'sonner';
import { assetUpsertSchema, type AssetUpsertInput } from '@smart-assets/shared';
import { api, apiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { HierarchyPicker } from '@/components/hierarchy/HierarchyPicker';
import { useMasterOptions } from '@/components/filter/AdvancedFilter';
import { AuditHistory } from '@/components/AuditHistory';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { formatMoney } from '@/lib/utils';

const DATE_FIELDS: [keyof AssetUpsertInput, string][] = [
  ['deliveryDate', 'Delivery Date'],
  ['invoiceDate', 'Invoice Date'],
  ['expiryDate', 'Expiry Date'],
  ['serviceStartDate', 'Service Start'],
  ['serviceEndDate', 'Service End'],
  ['warrantyStartDate', 'Warranty Start'],
  ['warrantyEndDate', 'Warranty End'],
  ['capitalisationDate', 'Capitalisation Date'],
  ['poDate', 'PO Date'],
];

/** Asset Registration (create) and Asset Modification (edit; location block locked). */
export function AssetFormPage({ mode }: { mode: 'create' | 'edit' }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isEdit = mode === 'edit';

  const { data: existing } = useQuery({
    queryKey: ['asset', id],
    enabled: isEdit && !!id,
    queryFn: async () => (await api.get(`/assets/${id}`)).data,
  });

  const { data: customFieldDefs = [] } = useQuery({
    queryKey: ['custom-fields'],
    queryFn: async () => (await api.get('/assets/custom-fields')).data,
  });

  const { data: departments = [] } = useMasterOptions('departments');
  const { data: custodians = [] } = useMasterOptions('custodians');
  const { data: suppliers = [] } = useMasterOptions('suppliers');
  const { data: manufacturers = [] } = useMasterOptions('manufacturers');

  const form = useForm<AssetUpsertInput>({
    resolver: zodResolver(assetUpsertSchema),
    defaultValues: {
      registerAs: 'PARENT', assetType: 'TANGIBLE', barcodes: [], quantity: 1,
      unitPrice: 0, createdThrough: 'MANUAL', customFields: {},
    } as any,
  });

  React.useEffect(() => {
    if (!existing) return;
    form.reset({
      ...existing,
      unitPrice: Number(existing.unitPrice),
      barcodes: existing.barcodes?.map((b: any) => b.value) ?? [],
      ...Object.fromEntries(
        DATE_FIELDS.map(([k]) => [k, existing[k] ? String(existing[k]).slice(0, 10) : null]),
      ),
      customFields: existing.customFields ?? {},
    });
  }, [existing]);

  const save = useMutation({
    mutationFn: async (values: AssetUpsertInput) => {
      if (isEdit && id) {
        const { locationId, departmentId, custodianId, ...payload } = values;
        return api.put(`/assets/${id}`, { ...payload, version: existing?.version });
      }
      return api.post('/assets', values);
    },
    onSuccess: () => {
      toast.success(isEdit ? 'Asset updated' : 'Asset registered');
      queryClient.invalidateQueries({ queryKey: ['/assets'] });
      navigate(isEdit ? '/assets/modify' : '/assets');
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const onInvalid = () => toast.error('Fix the highlighted fields before saving');
  const err = (k: keyof AssetUpsertInput) => (form.formState.errors as any)[k]?.message as string | undefined;

  const [barcodeDraft, setBarcodeDraft] = React.useState('');
  const barcodes = form.watch('barcodes');
  const registerAs = form.watch('registerAs');

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)} aria-label="Back">
          <ArrowLeft />
        </Button>
        <h1 className="text-xl font-semibold">{isEdit ? `Modify Asset ${existing?.assetCode ?? ''}` : 'Asset Registration'}</h1>
        {isEdit && existing && <Badge variant="muted">{existing.status}</Badge>}
      </div>

      <form onSubmit={form.handleSubmit((v) => save.mutate(v), onInvalid)} className="space-y-4" noValidate>
        {/* ── Panel 1: Asset Details ── */}
        <Card>
          <CardHeader><CardTitle>Asset Details</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Register As" error={err('registerAs')}>
              <Controller
                control={form.control}
                name="registerAs"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PARENT">Parent</SelectItem>
                      <SelectItem value="CHILD">Child</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            {registerAs === 'CHILD' && (
              <Field label="Parent Code" error={err('parentId')}>
                <ParentPicker control={form.control} />
              </Field>
            )}
            <Field label="Asset Type" error={err('assetType')}>
              <Controller
                control={form.control}
                name="assetType"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TANGIBLE">Tangible</SelectItem>
                      <SelectItem value="INTANGIBLE">Intangible</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <div className="sm:col-span-2 lg:col-span-3">
              <Label className="mb-1 block">Category (4 levels) {err('categoryId') && <span className="text-destructive">— {err('categoryId')}</span>}</Label>
              <Controller
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <HierarchyPicker
                    kind="category"
                    value={field.value || null}
                    onChange={(catId, node) => {
                      field.onChange(catId ?? '');
                      if (node?.assetLife != null && !form.getValues('assetLife')) form.setValue('assetLife', node.assetLife);
                    }}
                    requireLeaf
                  />
                )}
              />
            </div>
            <Field label="Asset Code *" error={err('assetCode')}>
              <Input {...form.register('assetCode')} disabled={isEdit} placeholder="e.g. AF-0001 (auto-generated if empty)" />
            </Field>
            <Field label="Description *" error={err('description')} className="sm:col-span-2">
              <Input {...form.register('description')} />
            </Field>
            <div className="sm:col-span-2 lg:col-span-3">
              <Label className="mb-1 block">Barcodes (multi)</Label>
              <div className="flex flex-wrap items-center gap-2">
                {barcodes.map((b) => (
                  <Badge key={b} variant="outline" className="gap-1 font-mono">
                    {b}
                    <button type="button" onClick={() => form.setValue('barcodes', barcodes.filter((x) => x !== b))} aria-label={`Remove ${b}`}>
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
                <Input
                  className="w-44"
                  placeholder="Add barcode + Enter"
                  value={barcodeDraft}
                  onChange={(e) => setBarcodeDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (barcodeDraft && !barcodes.includes(barcodeDraft)) {
                        form.setValue('barcodes', [...barcodes, barcodeDraft]);
                        setBarcodeDraft('');
                      }
                    }
                  }}
                />
              </div>
            </div>
            <Field label="Asset No. / Ref Code"><Input {...form.register('assetNo')} /></Field>
            <Field label="Ref Code"><Input {...form.register('refCode')} /></Field>
            <Field label="Manufacturer Serial No"><Input {...form.register('serialNo')} /></Field>
            <Field label="Metallic Tag Number"><Input {...form.register('metallicTagNumber')} /></Field>
            <Field label="Warranty Type"><Input {...form.register('warrantyType')} placeholder="e.g. Standard / Extended / AMC" /></Field>
            <Field label="Operational">
              <Controller
                control={form.control}
                name="isOperational"
                render={({ field }) => (
                  <Select value={field.value === false ? 'false' : 'true'} onValueChange={(v) => field.onChange(v === 'true')}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">Operational</SelectItem>
                      <SelectItem value="false">Not operational</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field label="Status">
              <Controller
                control={form.control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value || 'ACTIVE'} onValueChange={field.onChange}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ACTIVE">Active</SelectItem>
                      <SelectItem value="PENDING">Pending</SelectItem>
                      <SelectItem value="INACTIVE">Inactive</SelectItem>
                      <SelectItem value="IN_MOVEMENT">In Movement</SelectItem>
                      <SelectItem value="IN_DISPOSAL">In Disposal</SelectItem>
                      <SelectItem value="DISPOSED">Disposed</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field label="Asset Life (months)" error={err('assetLife')}>
              <Input type="number" {...form.register('assetLife')} />
            </Field>
            
            <Field label="Condition" error={err('condition')}>
              <Select value={form.watch('condition')} onValueChange={v => form.setValue('condition', v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select condition" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NEW">New</SelectItem>
                  <SelectItem value="GOOD">Good</SelectItem>
                  <SelectItem value="FAIR">Fair</SelectItem>
                  <SelectItem value="POOR">Poor</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <Field label="Bookable" error={err('bookable')} className="flex items-center gap-2 mt-8">
              <input 
                type="checkbox" 
                className="w-4 h-4 rounded border-border/50 text-primary focus:ring-primary cursor-pointer"
                {...form.register('bookable')}
              />
              <span className="text-sm font-medium">Allow resource booking</span>
            </Field>
            <Field label="PO Number"><Input {...form.register('poNumber')} /></Field>
            <Field label="Unit Price" error={err('unitPrice')}>
              <Input type="number" step="0.01" min={0} {...form.register('unitPrice')} />
            </Field>
            <Field label="Transaction No"><Input {...form.register('transactionNo')} /></Field>
            <Field label="Invoice Number"><Input {...form.register('invoiceNumber')} /></Field>
            <Field label="Remarks" className="sm:col-span-2 lg:col-span-3">
              <Textarea rows={2} {...form.register('remarks')} />
            </Field>
            {DATE_FIELDS.map(([key, label]) => (
              <Field key={key} label={label} error={err(key)}>
                <Input type="date" {...form.register(key as any)} />
              </Field>
            ))}
          </CardContent>
        </Card>

        {/* ── Panel 2: Location Details ── */}
        <Card>
          <CardHeader>
            <CardTitle>
              Location & Department
              {isEdit && <span className="ml-2 text-sm font-normal text-amber-500">(Must use Asset Movement workflow to relocate or change department)</span>}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-3">
              <Label className="mb-1 block">Location (Company → Room) {err('locationId') && <span className="text-destructive">— {err('locationId')}</span>}</Label>
              <Controller
                control={form.control}
                name="locationId"
                render={({ field }) => (
                  <HierarchyPicker kind="location" value={field.value || null} onChange={(v) => field.onChange(v ?? '')} requireLeaf disabled={isEdit} />
                )}
              />
            </div>
            <Field label="Quantity" error={err('quantity')}>
              <Input type="number" min={1} {...form.register('quantity')} />
            </Field>
            <Field label="Department">
              <RefSelect control={form.control} name="departmentId" options={departments} disabled={isEdit} />
            </Field>
            <Field label="Custodian">
              <RefSelect control={form.control} name="custodianId" options={custodians} disabled={isEdit} />
            </Field>
            <Field label="Supplier">
              <RefSelect control={form.control} name="supplierId" options={suppliers} />
            </Field>
            <Field label="Manufacturer">
              <RefSelect control={form.control} name="manufacturerId" options={manufacturers} />
            </Field>
          </CardContent>
        </Card>

        {/* ── Panel 3: Other Details ── */}
        <Card>
          <CardHeader><CardTitle>Other Details</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Asset Created Through">
              <Input {...form.register('createdThrough')} />
            </Field>
            <Field label="JDE State"><Input {...form.register('jdeState')} /></Field>
            <Field label="DN No"><Input {...form.register('dnNo')} /></Field>
            <Field label="Request No"><Input {...form.register('requestNo')} /></Field>
            {customFieldDefs.map((def: any) => (
              <Field key={def.key} label={def.label}>
                <Controller
                  control={form.control}
                  name={`customFields.${def.key}` as any}
                  render={({ field }) =>
                    def.fieldType === 'SELECT' ? (
                      <Select value={(field.value as string) ?? undefined} onValueChange={field.onChange}>
                        <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                        <SelectContent>
                          {(JSON.parse(def.options ?? '[]') as string[]).map((o) => (
                            <SelectItem key={o} value={o}>{o}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : def.fieldType === 'BOOLEAN' ? (
                      <Select value={field.value == null ? undefined : String(field.value)} onValueChange={(v) => field.onChange(v === 'true')}>
                        <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="true">Yes</SelectItem>
                          <SelectItem value="false">No</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        type={def.fieldType === 'NUMBER' ? 'number' : def.fieldType === 'DATE' ? 'date' : 'text'}
                        value={(field.value as string) ?? ''}
                        onChange={(e) => field.onChange(def.fieldType === 'NUMBER' ? Number(e.target.value) : e.target.value)}
                      />
                    )
                  }
                />
              </Field>
            ))}
            {isEdit && id && (
              <div className="sm:col-span-2 lg:col-span-3">
                <AttachmentsBlock assetId={id} existing={existing} />
              </div>
            )}
            {!isEdit && (
              <p className="text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">
                <FileUp className="mr-1 inline h-4 w-4" />
                Save the asset first, then attach images and documents from the modification screen or the Image Upload module.
              </p>
            )}
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => navigate(-1)}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : isEdit ? 'Save Changes' : 'Register Asset'}
          </Button>
        </div>
      </form>

      {isEdit && id && (
        <Tabs defaultValue="history">
          <TabsList>
            <TabsTrigger value="history">Audit History</TabsTrigger>
            <TabsTrigger value="depreciation">Depreciation</TabsTrigger>
          </TabsList>
          <TabsContent value="history">
            <Card><CardContent className="p-4"><AuditHistory endpoint={`/assets/${id}/history`} /></CardContent></Card>
          </TabsContent>
          <TabsContent value="depreciation">
            <DepreciationTab assetId={id} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

function Field({ label, error, className, children }: { label: string; error?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`space-y-1.5 ${className ?? ''}`}>
      <Label>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function RefSelect({ control, name, options, disabled }: { control: any; name: string; options: { id: string; name: string }[]; disabled?: boolean }) {
  return (
    <Controller
      control={control}
      name={name as any}
      render={({ field }) => (
        <Select value={field.value ?? undefined} onValueChange={field.onChange} disabled={disabled}>
          <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
          <SelectContent>
            {options.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    />
  );
}

function ParentPicker({ control }: { control: any }) {
  const [q, setQ] = React.useState('');
  const { data } = useQuery({
    queryKey: ['parent-search', q],
    queryFn: async () =>
      (await api.get('/assets', { params: { search: q, pageSize: 10, advanced: JSON.stringify({}) } })).data,
    enabled: q.length >= 2,
  });
  return (
    <Controller
      control={control}
      name="parentId"
      render={({ field }) => (
        <div className="space-y-1">
          <Input placeholder="Search parent by code…" value={q} onChange={(e) => setQ(e.target.value)} />
          {data?.rows?.length > 0 && (
            <Select value={field.value ?? undefined} onValueChange={field.onChange}>
              <SelectTrigger><SelectValue placeholder="Pick parent" /></SelectTrigger>
              <SelectContent>
                {data.rows.map((a: any) => (
                  <SelectItem key={a.id} value={a.id}>{a.assetCode} — {a.description}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      )}
    />
  );
}

function AttachmentsBlock({ assetId, existing }: { assetId: string; existing: any }) {
  const queryClient = useQueryClient();
  const imgRef = React.useRef<HTMLInputElement>(null);
  const docRef = React.useRef<HTMLInputElement>(null);

  async function upload(kind: 'images' | 'documents', file: File) {
    const fd = new FormData();
    fd.append('file', file);
    try {
      await api.post(`/assets/${assetId}/${kind}`, fd);
      toast.success(`${kind === 'images' ? 'Image' : 'Document'} uploaded`);
      queryClient.invalidateQueries({ queryKey: ['asset', assetId] });
    } catch (e) {
      toast.error(apiError(e));
    }
  }

  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Attachments</span>
        <input ref={imgRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload('images', e.target.files[0])} />
        <input ref={docRef} type="file" hidden onChange={(e) => e.target.files?.[0] && upload('documents', e.target.files[0])} />
        <Button type="button" variant="outline" size="sm" onClick={() => imgRef.current?.click()}>Add Image</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => docRef.current?.click()}>Add Document</Button>
      </div>
      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        {existing?.images?.map((i: any) => <Badge key={i.id} variant="muted">{i.fileName}{i.isPrimary && ' ★'}</Badge>)}
        {existing?.documents?.map((d: any) => <Badge key={d.id} variant="outline">{d.fileName}</Badge>)}
        {!existing?.images?.length && !existing?.documents?.length && 'No attachments yet'}
      </div>
    </div>
  );
}

function DepreciationTab({ assetId }: { assetId: string }) {
  const { data } = useQuery({
    queryKey: ['depreciation', assetId],
    queryFn: async () => (await api.get(`/assets/${assetId}/depreciation`)).data,
  });
  if (!data) return null;
  return (
    <Card>
      <CardContent className="p-4">
        <div className="mb-3 flex gap-6 text-sm">
          <div><span className="text-muted-foreground">Unit Price:</span> <b>{formatMoney(data.unitPrice)}</b></div>
          <div><span className="text-muted-foreground">Life:</span> <b>{data.assetLife} yrs</b></div>
          <div><span className="text-muted-foreground">Current Book Value:</span> <b className="text-primary">{formatMoney(data.bookValue)}</b></div>
        </div>
        {data.schedule.length === 0 ? (
          <p className="text-sm text-muted-foreground">Set a unit price and asset life to compute the schedule.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-1">Year</th><th>Opening</th><th>Depreciation</th><th>Closing</th>
              </tr>
            </thead>
            <tbody>
              {data.schedule.map((r: any) => (
                <tr key={r.year} className="border-b last:border-0">
                  <td className="py-1">{r.year}</td>
                  <td>{formatMoney(r.openingValue)}</td>
                  <td>{formatMoney(r.depreciation)}</td>
                  <td>{formatMoney(r.closingValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
