import * as React from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Upload, X } from 'lucide-react';
import { api, apiError } from '@/lib/api';
import { Button } from '@/components/ui/button';

/** Browser-direct upload via presigned PUT; stores only the object key. */
export function PhotoUpload({
  prefix,
  value,
  onChange,
}: {
  prefix: string;
  value: string | null;
  onChange: (key: string | null) => void;
}) {
  const [url, setUrl] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    let live = true;
    if (value) {
      api
        .get('/storage/url', { params: { key: value } })
        .then(({ data }) => live && setUrl(data.url))
        .catch(() => setUrl(null));
    } else setUrl(null);
    return () => {
      live = false;
    };
  }, [value]);

  async function handleFile(file: File) {
    setBusy(true);
    try {
      const { data } = await api.post('/storage/presign-put', {
        prefix,
        fileName: file.name,
        contentType: file.type,
      });
      await axios.put(data.url, file, { headers: { 'Content-Type': file.type } });
      onChange(data.key);
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      {url ? (
        <img src={url} alt="Photo" className="h-16 w-16 rounded-md border object-cover" />
      ) : (
        <div className="flex h-16 w-16 items-center justify-center rounded-md border bg-muted text-xs text-muted-foreground">
          No photo
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
      />
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => inputRef.current?.click()}>
        <Upload /> {busy ? 'Uploading…' : 'Upload'}
      </Button>
      {value && (
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
          <X /> Remove
        </Button>
      )}
    </div>
  );
}
