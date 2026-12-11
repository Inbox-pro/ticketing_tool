import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { KanbanBoard } from './KanbanBoard';
import { kanbanApi } from '../services/api';

const mockUpdateIssue = vi.fn();

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    issues: [
      {
        id: 'INB-101',
        title: 'Blocked Auth Ticket',
        description: '',
        type: 'Bug',
        status: 'Blocked',
        priority: 'High',
        supportLevel: 'L1',
        reporterId: 'u1',
        assigneeId: 'u1',
        projectId: 'proj-1',
        labels: [],
        createdDate: new Date().toISOString(),
        updatedDate: new Date().toISOString(),
        responseSLAHours: 2,
        resolutionSLAHours: 8,
      },
    ],
    projects: [
      { id: 'proj-1', key: 'INB', name: 'Inbox CRM' },
      { id: 'proj-2', key: 'INT', name: 'Internal Tools' },
    ],
    users: [{ id: 'u1', name: 'Tejas Admin', role: 'Admin', supportLevels: ['L1'] }],
    sprints: [{ id: 'sprint-1', projectId: 'proj-1', name: 'Sprint 1', status: 'active' }],
    epics: [],
    currentUser: { id: 'u1', name: 'Tejas Admin', role: 'Admin' },
    updateIssue: mockUpdateIssue,
    createIssue: vi.fn(() => ({ id: 'INB-102' })),
  }),
}));

describe('KanbanBoard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads board columns including Blocked and updates issue status on drag-and-drop', async () => {
    const sampleBoardIssue = {
      id: 'INB-101',
      title: 'Blocked Auth Ticket',
      status: 'Blocked',
      priority: 'High',
      type: 'Bug',
      supportLevel: 'L1',
      projectId: 'proj-1',
      createdDate: new Date().toISOString(),
      updatedDate: new Date().toISOString(),
      responseSLAHours: 2,
      resolutionSLAHours: 8,
      labels: [],
    };
    vi.spyOn(kanbanApi, 'getBoard').mockImplementation(async (params?: any) => {
      const matches = !params?.search || sampleBoardIssue.title.toLowerCase().includes(String(params.search).toLowerCase());
      return {
        columns: [],
        issues: matches ? [sampleBoardIssue] : [],
        groupedIssues: {},
        totalCount: matches ? 1 : 0,
      };
    });
    vi.spyOn(kanbanApi, 'updateStatus').mockResolvedValue({ id: 'INB-101', status: 'In Progress' });

    render(
      <MemoryRouter>
        <KanbanBoard />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Blocked Auth Ticket')).toBeTruthy();
    });

    const card = screen.getByText('Blocked Auth Ticket').closest('[draggable="true"]')!;
    const dataTransfer = {
      data: {} as Record<string, string>,
      setData(k: string, v: string) {
        this.data[k] = v;
      },
      getData(k: string) {
        return this.data[k];
      },
    };
    fireEvent.dragStart(card, { dataTransfer });

    const inProgressCol = screen.getByRole('heading', { name: 'In Progress' }).closest('div[class*="rounded-xl"]')!;
    fireEvent.dragOver(inProgressCol, { dataTransfer });
    fireEvent.drop(inProgressCol, { dataTransfer });

    expect(mockUpdateIssue).toHaveBeenCalledWith('INB-101', { status: 'In Progress' });
    expect(kanbanApi.updateStatus).not.toHaveBeenCalled();

    // Verify keyboard-accessible column status move selector works without drag-and-drop
    const keyboardMover = screen.getByLabelText('Change status for INB-101') as HTMLSelectElement;
    fireEvent.change(keyboardMover, { target: { value: 'Testing' } });
    expect(mockUpdateIssue).toHaveBeenCalledWith('INB-101', { status: 'Testing' });

    // Test board search filtering and create issue modal
    fireEvent.change(screen.getByPlaceholderText(/Filter board tickets/i), { target: { value: 'NO-MATCH' } });
    await waitFor(() => {
      expect(screen.queryByText('Blocked Auth Ticket')).toBeNull();
    });
    fireEvent.change(screen.getByPlaceholderText(/Filter board tickets/i), { target: { value: '' } });
    await waitFor(() => {
      expect(screen.getByText('Blocked Auth Ticket')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Create Issue/i }));
    expect(screen.getByText(/Create New Issue/i)).toBeTruthy();
  });

  it('reads ?project query param so project-scoped board links preserve selected project', async () => {
    const getBoardSpy = vi.spyOn(kanbanApi, 'getBoard').mockResolvedValue({
      columns: [],
      issues: [],
      groupedIssues: {},
      totalCount: 0,
    });

    render(
      <MemoryRouter initialEntries={['/board?project=proj-2']}>
        <KanbanBoard />
      </MemoryRouter>,
    );

    const projectSelect = screen.getByLabelText('Filter board by project') as HTMLSelectElement;
    expect(projectSelect.value).toBe('proj-2');
    await waitFor(() => {
      expect(getBoardSpy).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'proj-2' }));
    });
  });

  it('rolls back optimistic serverBoardIssues column movement when updateIssue returns false', async () => {
    const sampleBoardIssue = {
      id: 'INB-101',
      title: 'Blocked Auth Ticket',
      status: 'Blocked',
      priority: 'High',
      type: 'Bug',
      supportLevel: 'L1',
      projectId: 'proj-1',
      createdDate: new Date().toISOString(),
      updatedDate: new Date().toISOString(),
      responseSLAHours: 2,
      resolutionSLAHours: 8,
      labels: [],
    };
    vi.spyOn(kanbanApi, 'getBoard').mockResolvedValue({
      columns: [],
      issues: [sampleBoardIssue],
      groupedIssues: {},
      totalCount: 1,
    });
    mockUpdateIssue.mockResolvedValueOnce(false);

    render(
      <MemoryRouter>
        <KanbanBoard />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Blocked Auth Ticket')).toBeTruthy();
    });

    const card = screen.getByText('Blocked Auth Ticket').closest('[draggable="true"]')!;
    const dataTransfer = {
      data: { 'text/plain': 'INB-101' } as Record<string, string>,
      setData(k: string, v: string) { this.data[k] = v; },
      getData(k: string) { return this.data[k] || ''; },
    };
    const inProgressCol = screen.getByRole('heading', { name: 'In Progress' }).closest('div[class*="rounded-xl"]')!;
    fireEvent.drop(inProgressCol, { dataTransfer });

    await waitFor(() => {
      const blockedCol = screen.getByRole('heading', { name: 'Blocked' }).closest('div[class*="rounded-xl"]')!;
      expect(blockedCol.textContent).toContain('Blocked Auth Ticket');
    });
  });
});
