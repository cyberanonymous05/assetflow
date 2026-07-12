import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { AssetPickerGrid } from '@/components/AssetPickerGrid';
import { Plus } from 'lucide-react';

export function AssetDirectoryPage() {
  const navigate = useNavigate();
  const [selected, setSelected] = React.useState<string[]>([]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Asset Directory</h1>
        <Button size="sm" onClick={() => navigate('/assets/new')}>
          <Plus className="w-4 h-4 mr-2" /> Register Asset
        </Button>
      </div>
      <AssetPickerGrid
        selected={selected}
        onSelectedChange={setSelected}
        onRowClick={(r) => navigate(`/assets/${r.id}/edit`)}
        exportName="asset-directory"
      />
    </div>
  );
}
