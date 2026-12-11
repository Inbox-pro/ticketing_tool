import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { it, expect, vi } from 'vitest';
import { useApp } from '../context/AppContext';
import { EpicsPage } from './EpicsPage';

vi.mock('../context/AppContext', () => ({ useApp: vi.fn() }));

it.each(['create', 'edit'] as const)('preserves the %s form after a failed save and closes after a retry', async (mode) => {
  const epic = { id: 'epic-1', projectId: 'proj-1', name: 'Current epic', status: 'To Do' };
  const createEpic = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(epic);
  const updateEpic = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  vi.mocked(useApp).mockReturnValue({
    epics: [epic], projects: [{ id: 'proj-1', key: 'PROJ', name: 'Project' }], issues: [],
    createEpic, updateEpic,
  } as unknown as ReturnType<typeof useApp>);

  render(<MemoryRouter><EpicsPage /></MemoryRouter>);
  fireEvent.click(mode === 'edit'
    ? screen.getByTitle('Edit Epic')
    : screen.getByRole('button', { name: 'Create Epic' }));
  const name = screen.getByPlaceholderText('e.g. Authentication & RBAC') as HTMLInputElement;
  fireEvent.change(name, { target: { value: 'Keep this draft' } });
  const form = name.closest('form')!;
  const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  fireEvent.click(submit);
  await waitFor(() => expect(submit.disabled).toBe(false));
  expect(name.value).toBe('Keep this draft');
  expect(screen.getByPlaceholderText('e.g. Authentication & RBAC')).toBe(name);
  const save = mode === 'edit' ? updateEpic : createEpic;
  expect(save).toHaveBeenCalledTimes(1);

  fireEvent.click(submit);
  await waitFor(() => expect(screen.queryByPlaceholderText('e.g. Authentication & RBAC')).toBeNull());
  expect(save).toHaveBeenCalledTimes(2);
});

it('sends dueDate: null when clearing an existing epic due date', async () => {
  const epic = {
    id: 'epic-1',
    projectId: 'proj-1',
    name: 'Epic With Date',
    status: 'To Do',
    dueDate: '2026-12-31T00:00:00.000Z',
  };
  const updateEpic = vi.fn().mockResolvedValueOnce(true);
  vi.mocked(useApp).mockReturnValue({
    epics: [epic],
    projects: [{ id: 'proj-1', key: 'PROJ', name: 'Project' }],
    issues: [],
    createEpic: vi.fn(),
    updateEpic,
  } as unknown as ReturnType<typeof useApp>);

  render(<MemoryRouter><EpicsPage /></MemoryRouter>);
  fireEvent.click(screen.getByTitle('Edit Epic'));
  const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
  expect(dateInput.value).toBe('2026-12-31');
  fireEvent.change(dateInput, { target: { value: '' } });
  fireEvent.submit(dateInput.closest('form')!);

  await waitFor(() => {
    expect(updateEpic).toHaveBeenCalledWith('epic-1', expect.objectContaining({ dueDate: null }));
  });
});
