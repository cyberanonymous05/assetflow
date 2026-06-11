import { describe, expect, it } from 'vitest';
import { validateImportRow } from './import';

describe('validateImportRow', () => {
  const valid = {
    assetCode: 'A-001',
    description: 'Laptop',
    categoryCode: 'IT',
    quantity: 1,
    unitPrice: '1200.50',
  };

  it('accepts a valid row', () => {
    expect(validateImportRow(valid)).toBeNull();
  });

  it('requires an asset identifier', () => {
    expect(validateImportRow({ ...valid, assetCode: undefined })).toMatch(/asset number/i);
  });

  it('accepts assetNo as identifier fallback', () => {
    expect(validateImportRow({ ...valid, assetCode: undefined, assetNo: 'N-1' })).toBeNull();
  });

  it('rejects bad quantity and price', () => {
    expect(validateImportRow({ ...valid, quantity: -2 })).toMatch(/quantity/i);
    expect(validateImportRow({ ...valid, unitPrice: 'abc' })).toMatch(/price/i);
  });

  it('requires category code or name', () => {
    expect(validateImportRow({ ...valid, categoryCode: undefined })).toMatch(/category/i);
    expect(validateImportRow({ ...valid, categoryCode: undefined, categoryName: 'IT' })).toBeNull();
  });
});
