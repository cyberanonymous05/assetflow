import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { toast } from 'sonner';
import { api, apiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { AssetPickerGrid } from '@/components/AssetPickerGrid';

/** Multi-select grid + image picker + bulk Upload. */
export function ImageUploadPage() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = React.useState<string[]>([]);
  const [files, setFiles] = React.useState<File[]>([]);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const upload = useMutation({
    mutationFn: async () => {
      let done = 0;
      for (const assetId of selected) {
        for (const file of files) {
          const fd = new FormData();
          fd.append('file', file);
          await api.post(`/assets/${assetId}/images`, fd);
          done++;
        }
      }
      return done;
    },
    onSuccess: (done) => {
      toast.success(`Uploaded ${done} image(s)`);
      setFiles([]);
      setSelected([]);
      queryClient.invalidateQueries({ queryKey: ['/assets'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Asset Image Upload</h1>
      <AssetPickerGrid
        selected={selected}
        onSelectedChange={setSelected}
        exportName="image-upload"
        bulkActions={
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => setFiles([...(e.target.files ?? [])])}
            />
            <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
              {files.length ? `${files.length} image(s) chosen` : 'Choose images'}
            </Button>
            <Button size="sm" disabled={!files.length || upload.isPending} onClick={() => upload.mutate()}>
              <Upload /> {upload.isPending ? 'Uploading…' : `Upload to ${selected.length} asset(s)`}
            </Button>
          </div>
        }
      />
    </div>
  );
}
