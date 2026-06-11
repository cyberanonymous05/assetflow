import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AssetPickerGrid } from '@/components/AssetPickerGrid';
import { AuditHistory } from '@/components/AuditHistory';

/** Main asset register: shared grid + advanced filter + expandable audit history. */
export function AssetRegisterPage() {
  const navigate = useNavigate();
  const [selected, setSelected] = React.useState<string[]>([]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Asset Register</h1>
        <Button size="sm" onClick={() => navigate('/assets/new')}>
          <Plus /> Register Asset
        </Button>
      </div>
      <AssetPickerGrid
        selected={selected}
        onSelectedChange={setSelected}
        onRowClick={(r) => navigate(`/assets/${r.id}/edit`)}
        exportName="asset-register"
      />
    </div>
  );
}
