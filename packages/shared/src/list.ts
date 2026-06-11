import { z } from 'zod';

/**
 * Generic server-side list contract used by every grid screen.
 * Filters are column-scoped; `search` is the grid's global search box.
 */

export const FILTER_OPS = [
  'eq',
  'neq',
  'contains',
  'startsWith',
  'gt',
  'gte',
  'lt',
  'lte',
  'in',
  'isNull',
  'notNull',
] as const;
export type FilterOp = (typeof FILTER_OPS)[number];

export const columnFilterSchema = z.object({
  field: z.string().min(1),
  op: z.enum(FILTER_OPS),
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional(),
});
export type ColumnFilter = z.infer<typeof columnFilterSchema>;

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(25),
  sortBy: z.string().optional(),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  search: z.string().optional(),
  /** JSON-encoded ColumnFilter[] when sent as a query string */
  filters: z
    .union([z.string(), z.array(columnFilterSchema)])
    .optional()
    .transform((v) => {
      if (v == null) return [] as ColumnFilter[];
      if (typeof v === 'string') {
        try {
          return z.array(columnFilterSchema).parse(JSON.parse(v));
        } catch {
          return [] as ColumnFilter[];
        }
      }
      return v;
    }),
  /** Only return active rows by default; pass 'all' to include inactive */
  activeOnly: z.coerce.boolean().optional(),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export interface ListResponse<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Reusable Advanced Filter payload (asset screens & reports) */
export const advancedFilterSchema = z.object({
  assetCode: z.string().optional(),
  description: z.string().optional(),
  categoryIds: z.array(z.string()).optional(), // any level; matched by subtree path
  locationIds: z.array(z.string()).optional(), // any level; matched by subtree path
  departmentIds: z.array(z.string()).optional(),
  custodianIds: z.array(z.string()).optional(),
  supplierIds: z.array(z.string()).optional(),
  status: z.string().optional(),
  createdFrom: z.string().optional(),
  createdTo: z.string().optional(),
  capitalisedFrom: z.string().optional(),
  capitalisedTo: z.string().optional(),
});
export type AdvancedFilter = z.infer<typeof advancedFilterSchema>;
