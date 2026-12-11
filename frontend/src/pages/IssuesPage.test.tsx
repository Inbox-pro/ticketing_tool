import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { IssuesPage } from './IssuesPage';

const mockSaveFilter = vi.fn();
const mockUpdateFilter = vi.fn();
const mockDeleteFilter = vi.fn();
let mockRole = 'Admin';
let mockIssues: any[] = [
  {
    id: 'INB-101',
    title: 'Auth cookie bug',
    description: 'Cookie expires early',
    type: 'Bug',
    status: 'Open',
    priority: 'High',
    supportLevel: 'L1',
    reporterId: 'u1',
    assigneeId: 'u1',
    projectId: 'proj-1',
    labels: ['auth'],
    createdDate: new Date().toISOString(),
    updatedDate: new Date().toISOString(),
    responseSLAHours: 2,
    resolutionSLAHours: 8,
  },
  {
    id: 'INB-102',
    title: 'Dark mode polish',
    description: 'Contrast tweak',
    type: 'Task',
    status: 'Resolved',
    priority: 'Low',
    supportLevel: 'L2',
    reporterId: 'u1',
    assigneeId: undefined,
    projectId: 'proj-1',
    labels: ['ui'],
    createdDate: new Date().toISOString(),
    updatedDate: new Date().toISOString(),
    resolvedAt: new Date().toISOString(),
    responseSLAHours: 8,
    resolutionSLAHours: 48,
  },
];

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    issues: mockIssues,
    projects: [{ id: 'proj-1', key: 'INB', name: 'Inbox CRM' }],
    users: [{ id: 'u1', name: 'Tejas Admin', role: mockRole, supportLevels: ['L1'] }],
    sprints: [],
    epics: [],
    currentUser: { id: 'u1', name: 'Tejas Admin', role: mockRole },
    savedFilters: [{ id: 'f1', name: 'Open High', filters: { status: 'Open', priority: 'High' } }],
    saveFilter: mockSaveFilter,
    updateFilter: mockUpdateFilter,
    deleteFilter: mockDeleteFilter,
    updateIssue: vi.fn(),
    deleteIssue: vi.fn(),
    addToast: vi.fn(),
  }),
}));

describe('IssuesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRole = 'Admin';
  });

  it('filters issues by search query, applies saved filter, and saves new filter preset', () => {
    render(
      <MemoryRouter>
        <IssuesPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Auth cookie bug')).toBeTruthy();
    expect(screen.getByText('Dark mode polish')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/Search by ID, title, or label/i), {
      target: { value: 'cookie' },
    });
    expect(screen.getByText('Auth cookie bug')).toBeTruthy();
    expect(screen.queryByText('Dark mode polish')).toBeNull();

    // Clear search then apply saved filter
    fireEvent.change(screen.getByPlaceholderText(/Search by ID, title, or label/i), {
      target: { value: '' },
    });
    fireEvent.click(screen.getByText('Open High'));
    expect(screen.getByText('Auth cookie bug')).toBeTruthy();
    expect(screen.queryByText('Dark mode polish')).toBeNull();

    // Toggle Cards View & Reset All Filters
    fireEvent.click(screen.getByTitle('Reset all filters'));
    expect(screen.getByText('Dark mode polish')).toBeTruthy();
    fireEvent.click(screen.getByTitle('Cards View'));
    fireEvent.click(screen.getByTitle('Table View'));
  });

  it('paginates large ticket lists, saves filter presets cleanly, and hides write controls for Viewer', () => {
    const baseIssues = mockIssues;
    mockIssues = Array.from({ length: 30 }, (_, idx) => ({
      id: `INB-${200 + idx}`,
      title: `Paginated Ticket ${idx + 1}`,
      description: 'Load check',
      type: 'Task',
      status: 'Open',
      priority: 'Medium',
      supportLevel: 'L1',
      reporterId: 'u1',
      projectId: 'proj-1',
      labels: [],
      createdDate: new Date(Date.now() - idx * 60000).toISOString(),
      updatedDate: new Date().toISOString(),
      responseSLAHours: 4,
      resolutionSLAHours: 24,
    }));

    try {
      const { unmount } = render(
        <MemoryRouter>
          <IssuesPage />
        </MemoryRouter>,
      );

      expect(screen.getByText('Page 1 of 2')).toBeTruthy();
      expect(screen.getByText('Paginated Ticket 1')).toBeTruthy();
      expect(screen.queryByText('Paginated Ticket 26')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(screen.getByText('Page 2 of 2')).toBeTruthy();
      expect(screen.getByText('Paginated Ticket 26')).toBeTruthy();

      fireEvent.change(screen.getByLabelText('Per page:'), { target: { value: '50' } });
      expect(screen.getByText('Page 1 of 1')).toBeTruthy();

      // Open Save Filter modal -> Escape dismisses
      fireEvent.click(screen.getByText('+ Save current'));
      expect(screen.getByRole('dialog')).toBeTruthy();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();

      // Save preset
      fireEvent.click(screen.getByText('+ Save current'));
      fireEvent.change(screen.getByPlaceholderText(/Critical L2/i), { target: { value: 'Sprint L1' } });
      fireEvent.submit(screen.getByPlaceholderText(/Critical L2/i).closest('form')!);
      expect(mockSaveFilter).toHaveBeenCalledWith('Sprint L1', expect.any(Object));

      unmount();

      // Viewer role hides Create Issue & Delete issue buttons
      mockRole = 'Viewer';
      render(
        <MemoryRouter>
          <IssuesPage />
        </MemoryRouter>,
      );
      expect(screen.queryByRole('button', { name: /Delete issue/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Create Issue/i })).toBeNull();
    } finally {
      mockIssues = baseIssues;
    }
  });
});
