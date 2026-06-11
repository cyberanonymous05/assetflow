import { listQuerySchema } from '@smart-assets/shared';
import { buildListArgs } from './list-query';

const cfg = { searchable: ['name', 'code'], sortable: ['name', 'createdAt'], defaultSort: 'name' };

describe('buildListArgs', () => {
  it('paginates with defaults', () => {
    const q = listQuerySchema.parse({});
    const args = buildListArgs(q, cfg);
    expect(args.skip).toBe(0);
    expect(args.take).toBe(25);
    expect(args.orderBy).toEqual([{ name: 'asc' }]);
  });

  it('applies global search across searchable fields', () => {
    const q = listQuerySchema.parse({ search: 'lap' });
    const args = buildListArgs(q, cfg);
    expect(args.where.AND).toEqual([
      { OR: [{ name: { contains: 'lap' } }, { code: { contains: 'lap' } }] },
    ]);
  });

  it('parses JSON filters and ignores non-whitelisted fields', () => {
    const q = listQuerySchema.parse({
      filters: JSON.stringify([
        { field: 'name', op: 'contains', value: 'x' },
        { field: 'passwordHash', op: 'eq', value: 'hack' },
      ]),
    });
    const args = buildListArgs(q, cfg);
    expect(args.where.AND).toEqual([{ name: { contains: 'x' } }]);
  });

  it('rejects unknown sort fields, falling back to default', () => {
    const q = listQuerySchema.parse({ sortBy: 'passwordHash', sortDir: 'desc' });
    const args = buildListArgs(q, cfg);
    expect(args.orderBy).toEqual([{ name: 'desc' }]);
  });

  it('caps pageSize at 500', () => {
    expect(() => listQuerySchema.parse({ pageSize: 10000 })).toThrow();
  });
});
