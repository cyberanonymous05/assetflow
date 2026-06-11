import { useQuery } from '@tanstack/react-query';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

// default marker assets don't resolve under bundlers; use a teal dot instead
const dotIcon = L.divIcon({
  className: '',
  html: '<div style="width:14px;height:14px;border-radius:50%;background:#0f766e;border:2px solid white;box-shadow:0 1px 4px rgba(0,0,0,.4)"></div>',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

export function MapPage() {
  const { data: points = [], isLoading } = useQuery({
    queryKey: ['map'],
    queryFn: async () => (await api.get('/analytics/map')).data,
  });

  if (isLoading) return <Skeleton className="h-96 w-full" />;

  const center: [number, number] = points.length
    ? [points[0].lat, points[0].lng]
    : [25.2048, 55.2708];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Location Map</h1>
      <Card>
        <CardContent className="p-2">
          <MapContainer center={center} zoom={11} style={{ height: '70vh', borderRadius: 8 }}>
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {points.map((p: any) => (
              <Marker key={p.id} position={[p.lat, p.lng]} icon={dotIcon}>
                <Popup>
                  <b>{p.name}</b>
                  <br />
                  {p.assetCount} asset(s)
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </CardContent>
      </Card>
      {!points.length && (
        <p className="text-sm text-muted-foreground">
          No locations carry coordinates yet — set latitude/longitude on Site nodes in the Locations master.
        </p>
      )}
    </div>
  );
}
