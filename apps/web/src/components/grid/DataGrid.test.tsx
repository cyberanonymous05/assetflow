import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DataGrid, type GridState } from './DataGrid';

interface Row {
  id: string;
  code: string;
  name: string;
}

const rows: Row[] = [
  { id: '1', code: 'D-100', name: 'IT' },
  { id: '2', code: 'D-200', name: 'Finance' },
];

const columns = [
  { key: 'code', label: 'Code' },
  { key: 'name', label: 'Name' },
];

const baseState: GridState = { page: 1, pageSize: 25, sortDir: 'asc', search: '', filters: [] };

describe('DataGrid', () => {
  it('renders rows and pagination summary', () => {
    render(
      <DataGrid columns={columns} rows={rows} total={2} state={baseState} onStateChange={() => {}} />,
    );
    expect(screen.getByText('D-100')).toBeInTheDocument();
    expect(screen.getByText('Finance')).toBeInTheDocument();
    expect(screen.getByText('1–2 of 2')).toBeInTheDocument();
  });

  it('emits sort changes when a header is clicked', () => {
    const onChange = vi.fn();
    render(
      <DataGrid columns={columns} rows={rows} total={2} state={baseState} onStateChange={onChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Code' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ sortBy: 'code', sortDir: 'asc' }));
  });

  it('emits search on Enter', () => {
    const onChange = vi.fn();
    render(
      <DataGrid columns={columns} rows={rows} total={2} state={baseState} onStateChange={onChange} />,
    );
    const input = screen.getByLabelText('Global search');
    fireEvent.change(input, { target: { value: 'fin' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ search: 'fin', page: 1 }));
  });

  it('supports multi-select with select-all', () => {
    const onSelected = vi.fn();
    render(
      <DataGrid
        columns={columns}
        rows={rows}
        total={2}
        state={baseState}
        onStateChange={() => {}}
        selectable
        selected={[]}
        onSelectedChange={onSelected}
      />,
    );
    fireEvent.click(screen.getByLabelText('Select all rows'));
    expect(onSelected).toHaveBeenCalledWith(['1', '2']);
  });

  it('shows the empty state', () => {
    render(
      <DataGrid columns={columns} rows={[]} total={0} state={baseState} onStateChange={() => {}} />,
    );
    expect(screen.getByText('No records found')).toBeInTheDocument();
  });
});
