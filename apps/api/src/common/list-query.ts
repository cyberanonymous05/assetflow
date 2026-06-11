import { ColumnFilter, ListQuery } from '@smart-assets/shared';

/**
 * Translates the shared ListQuery contract into Prisma findMany args.
 * `searchable` are the string columns the global search box matches;
 * `sortable`/`filterable` whitelists prevent arbitrary field probing.
 */
export interface ListConfig {
  searchable: string[];
  sortable: string[];
  filterable?: string[];
  defaultSort?: string;
}

function filterToPrisma(f: ColumnFilter): Record<string, unknown> | null {
  const { field, op, value } = f;
  switch (op) {
    case 'eq':
      return { [field]: { equals: value } };
    case 'neq':
      return { [field]: { not: value } };
    case 'contains':
      return { [field]: { contains: String(value ?? '') } };
    case 'startsWith':
      return { [field]: { startsWith: String(value ?? '') } };
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte':
      return { [field]: { [op]: value } };
    case 'in':
      return { [field]: { in: Array.isArray(value) ? value : [value] } };
    case 'isNull':
      return { [field]: { equals: null } };
    case 'notNull':
      return { [field]: { not: null } };
    default:
      return null;
  }
}

export function buildListArgs(q: ListQuery, cfg: ListConfig) {
  const where: Record<string, unknown> = {};
  const and: Record<string, unknown>[] = [];

  if (q.search && cfg.searchable.length) {
    and.push({ OR: cfg.searchable.map((f) => ({ [f]: { contains: q.search } })) });
  }

  const allowed = new Set(cfg.filterable ?? [...cfg.searchable, ...cfg.sortable]);
  for (const f of q.filters ?? []) {
    if (!allowed.has(f.field)) continue;
    const clause = filterToPrisma(f);
    if (clause) and.push(clause);
  }

  if (q.activeOnly) and.push({ isActive: true });
  if (and.length) where.AND = and;

  const sortBy = q.sortBy && cfg.sortable.includes(q.sortBy) ? q.sortBy : cfg.defaultSort;
  const orderBy = sortBy ? [{ [sortBy]: q.sortDir }] : undefined;

  return {
    where,
    orderBy,
    skip: (q.page - 1) * q.pageSize,
    take: q.pageSize,
  };
}
