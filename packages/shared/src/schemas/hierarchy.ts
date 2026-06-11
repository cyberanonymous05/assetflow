import { z } from 'zod';
import { CATEGORY_MAX_LEVEL, LOCATION_MAX_LEVEL } from '../enums';

export const categoryUpsertSchema = z.object({
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(200),
  parentId: z.string().uuid().optional().nullable(),
  assetLife: z.coerce.number().int().min(0).max(200).optional().nullable(),
  isActive: z.boolean().default(true),
  version: z.number().int().optional(),
});
export type CategoryUpsertInput = z.infer<typeof categoryUpsertSchema>;

export const locationUpsertSchema = z.object({
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(200),
  parentId: z.string().uuid().optional().nullable(),
  geoLat: z.coerce.number().min(-90).max(90).optional().nullable(),
  geoLng: z.coerce.number().min(-180).max(180).optional().nullable(),
  isActive: z.boolean().default(true),
  version: z.number().int().optional(),
});
export type LocationUpsertInput = z.infer<typeof locationUpsertSchema>;

export interface HierarchyNode {
  id: string;
  code: string;
  name: string;
  level: number;
  parentId: string | null;
  path: string; // '/rootId/childId/.../selfId'
  assetLife?: number | null;
  geoLat?: number | null;
  geoLng?: number | null;
  isActive: boolean;
  hasChildren?: boolean;
  children?: HierarchyNode[];
}

export function maxLevelFor(kind: 'category' | 'location'): number {
  return kind === 'category' ? CATEGORY_MAX_LEVEL : LOCATION_MAX_LEVEL;
}

/** Build a materialized path for a node given its parent's path. */
export function buildPath(parentPath: string | null, selfId: string): string {
  return `${parentPath ?? ''}/${selfId}`;
}

/** True if `nodePath` lies inside the subtree rooted at `ancestorPath`. */
export function isInSubtree(nodePath: string, ancestorPath: string): boolean {
  return nodePath === ancestorPath || nodePath.startsWith(`${ancestorPath}/`);
}
