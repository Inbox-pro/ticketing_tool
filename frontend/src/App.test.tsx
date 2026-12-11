import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';

const mockUseApp = vi.fn();

vi.mock('./context/AppContext', () => ({
  AppProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useApp: () => mockUseApp(),
}));

describe('App Router & Guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('clears only ticketing data when recovering from a render error', () => {
    window.history.pushState({}, '', '/');
    const ownedKeys = ['inbox_auth_token', 'inbox_theme_override', 'inbox_projects', 'inbox_auth_session'];
    for (const key of [...ownedKeys, 'other-app-data', 'inbox_unrelated']) {
      localStorage.setItem(key, 'test-value');
    }
    mockUseApp.mockImplementation(() => { throw new Error('test render failure'); });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(<App />);
      fireEvent.click(screen.getByRole('button', { name: /reset local cache/i }));
      for (const key of ownedKeys) expect(localStorage.getItem(key)).toBeNull();
      expect(localStorage.getItem('other-app-data')).toBe('test-value');
      expect(localStorage.getItem('inbox_unrelated')).toBe('test-value');
    } finally {
      consoleError.mockRestore();
      localStorage.clear();
    }
  });

  it('renders loading indicator while auth state is resolving', () => {
    window.history.pushState({}, '', '/');
    mockUseApp.mockReturnValue({
      isAuthenticated: false,
      isAuthLoading: true,
      currentUser: { id: 'u1', role: 'Viewer' },
      settings: {},
    });

    render(<App />);
    expect(screen.getByText('Verifying session...')).toBeTruthy();
  });

  it('redirects unauthenticated users to /login and renders LoginPage', async () => {
    window.history.pushState({}, '', '/');
    mockUseApp.mockReturnValue({
      isAuthenticated: false,
      isAuthLoading: false,
      currentUser: { id: 'u1', role: 'Viewer' },
      settings: {},
      users: [],
      login: vi.fn(),
    });

    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in/i })).toBeTruthy();
    });
  });

  it('shows AccessDeniedPage when authenticated role lacks permission for /admin', async () => {
    window.history.pushState({}, '', '/admin');
    const logout = vi.fn(async () => {
      mockUseApp.mockReturnValue({ isAuthenticated: false, isAuthLoading: false });
    });
    mockUseApp.mockReturnValue({
      isAuthenticated: true,
      isAuthLoading: false,
      currentUser: { id: 'u2', name: 'Viewer User', role: 'Viewer', supportLevels: ['L1'] },
      settings: {},
      theme: 'light',
      toggleTheme: vi.fn(),
      unreadNotificationCount: 0,
      refreshNotifications: vi.fn(),
      notifications: [],
      markNotificationRead: vi.fn(),
      markAllNotificationsRead: vi.fn(),
      isNotificationsLoading: false,
      notificationsError: null,
      users: [],
      projects: [],
      issues: [],
      sprints: [],
      epics: [],
      toasts: [],
      removeToast: vi.fn(),
      switchUser: vi.fn(),
      resetAllData: vi.fn(),
      logout,
      createIssue: vi.fn(),
    });

    render(<App />);
    await waitFor(
      () => {
        expect(screen.getByText(/Permission Denied for/i)).toBeTruthy();
      },
      { timeout: 4000 },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Switch Account' }));
    expect(logout).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe('/login');
  });

  it('honors the full saved destination when the login guard redirects', async () => {
    const from = { pathname: '/forgot-password', search: '?resume=1', hash: '#details' };
    window.history.pushState({ usr: { from } }, '', '/login');
    mockUseApp.mockReturnValue({ isAuthenticated: true, isAuthLoading: false });
    // The destination itself is public-only and subsequently redirects home.
    const destinations: string[] = [];
    const replaceState = window.history.replaceState.bind(window.history);
    const spy = vi.spyOn(window.history, 'replaceState').mockImplementation((state, title, url) => {
      if (url) destinations.push(String(url));
      replaceState(state, title, url);
    });
    try {
      render(<App />);
      await waitFor(() => expect(destinations).toContain('/forgot-password?resume=1#details'));
    } finally {
      spy.mockRestore();
    }
  });

  it('renders EpicsPage at /epics for Admin and shows Epics & Roadmap on access denied for Support Agent', async () => {
    window.history.pushState({}, '', '/epics');
    mockUseApp.mockReturnValue({
      isAuthenticated: true,
      isAuthLoading: false,
      currentUser: { id: 'u1', name: 'Admin User', role: 'Admin', supportLevels: ['L1'] },
      settings: {},
      theme: 'light',
      toggleTheme: vi.fn(),
      unreadNotificationCount: 0,
      refreshNotifications: vi.fn(),
      notifications: [],
      markNotificationRead: vi.fn(),
      markAllNotificationsRead: vi.fn(),
      isNotificationsLoading: false,
      notificationsError: null,
      users: [],
      projects: [{ id: 'proj-1', key: 'INB', name: 'Inbox CRM' }],
      issues: [],
      sprints: [],
      epics: [{ id: 'ep-1', projectId: 'proj-1', name: 'Core Platform', description: 'Foundation', color: '#3b82f6', status: 'In Progress' }],
      createEpic: vi.fn(),
      updateEpic: vi.fn(),
      deleteEpic: vi.fn(),
      updateIssue: vi.fn(),
      addToast: vi.fn(),
      toasts: [],
      removeToast: vi.fn(),
      switchUser: vi.fn(),
      resetAllData: vi.fn(),
      logout: vi.fn(),
      createIssue: vi.fn(),
    });

    const { unmount } = render(<App />);
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: /Epics & Roadmap/i })).toBeTruthy();
        expect(screen.getByText('Core Platform')).toBeTruthy();
        expect(screen.queryByRole('heading', { name: /Backlog & Sprints/i })).toBeNull();
      },
      { timeout: 4000 },
    );
    unmount();

    mockUseApp.mockReturnValue({
      isAuthenticated: true,
      isAuthLoading: false,
      currentUser: { id: 'u2', name: 'L1 Support', role: 'Support Agent', supportLevels: ['L1'] },
      settings: {},
      theme: 'light',
      toggleTheme: vi.fn(),
      unreadNotificationCount: 0,
      refreshNotifications: vi.fn(),
      notifications: [],
      markNotificationRead: vi.fn(),
      markAllNotificationsRead: vi.fn(),
      isNotificationsLoading: false,
      notificationsError: null,
      users: [],
      projects: [],
      issues: [],
      sprints: [],
      epics: [],
      toasts: [],
      removeToast: vi.fn(),
      switchUser: vi.fn(),
      resetAllData: vi.fn(),
      logout: vi.fn(),
      createIssue: vi.fn(),
    });

    render(<App />);
    await waitFor(
      () => {
        expect(screen.getByText(/Permission Denied for Epics & Roadmap/i)).toBeTruthy();
      },
      { timeout: 4000 },
    );
  });
});
