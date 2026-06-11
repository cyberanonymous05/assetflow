import * as React from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';
import bwipjs from 'bwip-js/browser';
import type { LabelTemplate } from '@smart-assets/shared';
import { api, apiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AssetPickerGrid } from '@/components/AssetPickerGrid';

interface LabelData {
  id: string;
  assetCode: string;
  description: string;
  categoryName: string;
  locationName: string;
  barcode: string;
}

/** Multi-select grid → generate printable barcode/QR labels from a template. */
export function PrintLabelsPage() {
  const [selected, setSelected] = React.useState<string[]>([]);
  const [labels, setLabels] = React.useState<LabelData[]>([]);
  const [templateId, setTemplateId] = React.useState<string | null>(null);

  const { data: templates = [] } = useQuery({
    queryKey: ['label-templates'],
    queryFn: async () => (await api.get('/settings/label-templates')).data as (LabelTemplate & { id: string })[],
  });
  const template = templates.find((t) => t.id === templateId) ?? templates[0];

  const generate = useMutation({
    mutationFn: async () => (await api.post('/assets/labels', { assetIds: selected })).data as LabelData[],
    onSuccess: (data) => {
      setLabels(data);
      setTimeout(() => window.print(), 300);
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Print Labels</h1>
      <AssetPickerGrid
        selected={selected}
        onSelectedChange={setSelected}
        exportName="labels"
        bulkActions={
          <div className="flex items-center gap-2">
            <Select value={template?.id} onValueChange={setTemplateId}>
              <SelectTrigger className="h-8 w-48"><SelectValue placeholder="Label template" /></SelectTrigger>
              <SelectContent>
                {templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button size="sm" onClick={() => generate.mutate()} disabled={!selected.length || generate.isPending}>
              <Printer /> Print {selected.length} label(s)
            </Button>
          </div>
        }
      />

      {labels.length > 0 && template && (
        <Card>
          <CardContent className="p-4">
            <div className="print-area flex flex-wrap gap-3 bg-white p-2">
              {labels.map((l) => (
                <Label key={l.id} label={l} template={template} />
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Label({ label, template }: { label: LabelData; template: LabelTemplate }) {
  const mmToPx = 3.78;
  return (
    <div
      className="flex items-center gap-2 overflow-hidden border border-dashed border-gray-300 bg-white p-1.5 text-black"
      style={{ width: template.widthMm * mmToPx, height: template.heightMm * mmToPx }}
    >
      {template.codeType === 'QR' ? (
        <QRCodeSVG value={label.barcode} size={Math.min(template.heightMm * mmToPx - 16, 90)} />
      ) : (
        <Code128 value={label.barcode} height={template.heightMm * mmToPx - 24} />
      )}
      <div className="min-w-0 text-[10px] leading-tight">
        {template.showAssetCode && <div className="truncate font-mono font-bold">{label.assetCode}</div>}
        {template.showDescription && <div className="line-clamp-2">{label.description}</div>}
        {template.showCategory && <div className="truncate text-gray-600">{label.categoryName}</div>}
        {template.showLocation && <div className="truncate text-gray-600">{label.locationName}</div>}
      </div>
    </div>
  );
}

function Code128({ value, height }: { value: string; height: number }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => {
    if (!ref.current) return;
    try {
      bwipjs.toCanvas(ref.current, {
        bcid: 'code128',
        text: value,
        scale: 2,
        height: Math.max(8, height / 4),
        includetext: false,
      });
    } catch {
      /* invalid content for code128 */
    }
  }, [value, height]);
  return <canvas ref={ref} />;
}
