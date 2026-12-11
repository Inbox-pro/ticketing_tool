import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import React from 'react';
import { AppProvider, useApp } from './AppContext';
import { storage } from '../services/storage';
import {
  authApi,
  usersApi,
  projectsApi,
  notificationsApi,
  issuesApi,
  epicsApi,
  sprintsApi,
  savedFiltersApi,
  settingsApi,
  activityApi,
  tokenStorage,
} from '../services/api';

describe('AppContext & useApp hook', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  });

  it('throws an error when useApp is called outside AppProvider', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const Broken = () => {
      useApp();
      return null;
    };
    expect(() => render(<Broken />)).toThrow('useApp must be used within an AppProvider');
    errSpy.mockRestore();
  });

  it('keeps the verified session identity when the directory omits that account', async () => {
    tokenStorage.setToken('valid-jwt');
    vi.spyOn(authApi, 'getMe').mockResolvedValue({
      id: 'verified-viewer',
      name: 'Verified Viewer',
      email: 'viewer@example.test',
      role: 'Viewer',
      department: 'Eng',
      supportLevels: ['L1'],
      avatar: '',
      timezone: 'UTC',
      status: 'Active',
    });
    vi.spyOn(usersApi, 'listUsers').mockResolvedValue([]);
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue([]);
    vi.spyOn(notificationsApi, 'getNotifications').mockResolvedValue([
      { id: 'db-n1', title: 'Alert', message: 'Test', type: 'system', read: false, createdAt: new Date().toISOString() },
    ]);
    vi.spyOn(issuesApi, 'listIssues').mockResolvedValue([]);
    vi.spyOn(epicsApi, 'listEpics').mockResolvedValue([]);
    vi.spyOn(sprintsApi, 'listSprints').mockResolvedValue([]);
    vi.spyOn(savedFiltersApi, 'listFilters').mockResolvedValue([
      { id: 'f1', name: 'Open Bugs', filters: { status: 'Open' } },
    ]);
    vi.spyOn(settingsApi, 'getSettings').mockResolvedValue({
      appName: 'Inbox',
      tagline: 'Aligned',
      workspaceName: 'Acme',
      theme: 'dark',
      notificationsEnabled: true,
      slaSettings: {
        l1ResponseHours: 4,
        l1ResolutionHours: 24,
        l2ResponseHours: 8,
        l2ResolutionHours: 48,
        l3ResponseHours: 16,
        l3ResolutionHours: 72,
        warningThresholdHours: 2,
      },
      slaRules: {
        Highest: { responseHours: 1, resolutionHours: 4 },
        High: { responseHours: 2, resolutionHours: 8 },
        Medium: { responseHours: 4, resolutionHours: 24 },
        Low: { responseHours: 8, resolutionHours: 48 },
        Lowest: { responseHours: 24, resolutionHours: 72 },
      },
      notifications: {
        issueAssigned: true,
        commentAdded: true,
        statusChanged: true,
        mention: true,
        sprintStarted: true,
        sprintCompleted: true,
      },
      preferences: {
        defaultIssueView: 'table',
        defaultProjectId: 'proj-1',
        dateFormat: 'YYYY-MM-DD',
        timeFormat: 'HH:mm',
      },
    });
    vi.spyOn(activityApi, 'getFeed').mockResolvedValue({ items: [], hasMore: false, total: 0 });

    let capturedCtx!: ReturnType<typeof useApp>;
    const Probe = () => {
      capturedCtx = useApp();
      return <div data-testid="auth">{String(capturedCtx.isAuthenticated)}</div>;
    };

    render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth').textContent).toBe('true');
    });
    expect(capturedCtx.unreadNotificationCount).toBe(1);
    expect(capturedCtx.theme).toBe('dark');
    expect(capturedCtx.currentUser).toMatchObject({ id: 'verified-viewer', role: 'Viewer' });

    const target = capturedCtx.users.find(user => user.id !== capturedCtx.currentUser.id)!;
    const verifiedTarget = { ...target, name: 'Verified switch target', role: 'QA' };
    vi.spyOn(authApi, 'login').mockResolvedValue({ accessToken: 'switched-test-session', user: verifiedTarget });
    let finishDirectory!: (users: typeof capturedCtx.users) => void;
    vi.mocked(usersApi.listUsers).mockImplementationOnce(() => new Promise(resolve => { finishDirectory = resolve; }));
    let switching!: Promise<boolean>;
    await act(async () => { switching = capturedCtx.switchUser(target.id, 'switch-test-fixture'); });
    expect(capturedCtx.currentUser).toMatchObject({ id: target.id, name: 'Verified switch target', role: 'QA' });
    await act(async () => {
      finishDirectory([]);
      expect(await switching).toBe(true);
    });

    let finishLogout!: (result: { success: boolean; message: string }) => void;
    vi.spyOn(authApi, 'logout').mockImplementation(
      () => new Promise(resolve => { finishLogout = resolve; }),
    );
    let signingOut!: Promise<void>;
    act(() => { signingOut = capturedCtx.logout(); });
    expect(capturedCtx.isAuthenticated).toBe(false);
    expect(tokenStorage.getToken()).toBeNull();
    await act(async () => {
      finishLogout({ success: true, message: 'Signed out' });
      await signingOut;
    });
  });

  it('exercises login, logout, theme, issues, escalation, comments, attachments, projects, sprints, epics, users, filters, notifications, and settings', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'jwt-new',
      user: {
        id: 'user-1',
        name: 'Tejas',
        email: 'tejas@inbox.io',
        role: 'Admin',
        department: 'Eng',
        supportLevels: ['L1', 'L2'],
        avatar: '',
        timezone: 'UTC',
        status: 'Active',
      },
    });
    vi.spyOn(authApi, 'logout').mockResolvedValue({ success: true, message: 'ok' });
    vi.spyOn(usersApi, 'listUsers').mockResolvedValue([]);
    vi.spyOn(usersApi, 'createUser').mockResolvedValue({
      id: 'user-99',
      name: 'New Dev',
      email: 'dev@inbox.io',
      role: 'Developer',
      department: 'Eng',
      supportLevels: ['L2'],
      avatar: '',
      timezone: 'UTC',
      status: 'Active',
    });
    vi.spyOn(usersApi, 'updateUser').mockResolvedValue({
      id: 'user-99',
      name: 'Updated Dev',
      email: 'dev@inbox.io',
      role: 'Developer',
      department: 'Eng',
      supportLevels: ['L2'],
      avatar: '',
      timezone: 'UTC',
      status: 'Active',
    });
    vi.spyOn(usersApi, 'changePassword').mockResolvedValue({ message: 'ok' });
    vi.spyOn(usersApi, 'deleteUser').mockResolvedValue({ message: 'deleted' });

    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue([]);
    vi.spyOn(projectsApi, 'createProject').mockResolvedValue({
      id: 'proj-99',
      key: 'NEWP',
      name: 'New Project',
      description: '',
      leadId: 'user-1',
      memberIds: ['user-1'],
      status: 'Active',
      createdDate: new Date().toISOString(),
    });
    vi.spyOn(projectsApi, 'updateProject').mockResolvedValue({
      id: 'proj-99',
      key: 'NEWP',
      name: 'New Project V2',
      description: '',
      leadId: 'user-1',
      memberIds: ['user-1'],
      status: 'Active',
      createdDate: new Date().toISOString(),
    });
    vi.spyOn(projectsApi, 'deleteProject').mockResolvedValue({ message: 'deleted' });

    vi.spyOn(issuesApi, 'listIssues').mockResolvedValue([]);
    vi.spyOn(issuesApi, 'createIssue').mockResolvedValue({ id: 'INB-5001' });
    vi.spyOn(issuesApi, 'updateStatus').mockResolvedValue({ id: 'INB-5001' });
    vi.spyOn(issuesApi, 'updateIssue').mockResolvedValue({ id: 'INB-5001' });
    vi.spyOn(issuesApi, 'escalateIssue').mockResolvedValue({ id: 'INB-5001' });
    vi.spyOn(issuesApi, 'addComment').mockResolvedValue({ id: 'c-server-1' });
    vi.spyOn(issuesApi, 'editComment').mockResolvedValue({ id: 'c-server-1' });
    vi.spyOn(issuesApi, 'deleteComment').mockResolvedValue({ success: true });
    vi.spyOn(issuesApi, 'deleteIssue').mockResolvedValue({ success: true });

    vi.spyOn(sprintsApi, 'listSprints').mockResolvedValue([]);
    vi.spyOn(sprintsApi, 'createSprint').mockResolvedValue({
      id: 'sprint-99',
      projectId: 'proj-1',
      name: 'Sprint 99',
      startDate: '2026-12-01',
      endDate: '2026-12-15',
      status: 'planned',
    });
    vi.spyOn(sprintsApi, 'updateSprint').mockResolvedValue({} as any);
    vi.spyOn(sprintsApi, 'startSprint').mockResolvedValue({} as any);
    vi.spyOn(sprintsApi, 'completeSprint').mockResolvedValue({} as any);
    vi.spyOn(sprintsApi, 'deleteSprint').mockResolvedValue({ success: true });

    vi.spyOn(epicsApi, 'listEpics').mockResolvedValue([]);
    vi.spyOn(epicsApi, 'createEpic').mockResolvedValue({
      id: 'epic-99',
      projectId: 'proj-1',
      name: 'Epic 99',
      description: '',
      color: '#3b82f6',
      status: 'To Do',
    });
    vi.spyOn(epicsApi, 'updateEpic').mockResolvedValue({} as any);
    vi.spyOn(epicsApi, 'deleteEpic').mockResolvedValue({ success: true });

    vi.spyOn(savedFiltersApi, 'listFilters').mockResolvedValue([]);
    vi.spyOn(savedFiltersApi, 'createFilter').mockResolvedValue({ id: 'flt-99', name: 'F99', filters: {} });
    vi.spyOn(savedFiltersApi, 'updateFilter').mockResolvedValue({ id: 'flt-99', name: 'F99 Edit', filters: {} });
    vi.spyOn(savedFiltersApi, 'deleteFilter').mockResolvedValue({ success: true });

    vi.spyOn(notificationsApi, 'getNotifications').mockResolvedValue([
      { id: 'srv-n1', title: 'S', message: 'M', type: 'system', read: false, createdAt: new Date().toISOString() },
    ]);
    vi.spyOn(notificationsApi, 'markAsRead').mockResolvedValue({} as any);
    vi.spyOn(notificationsApi, 'markAllAsRead').mockResolvedValue({ success: true, count: 1 });

    vi.spyOn(settingsApi, 'getSettings').mockRejectedValue(new Error('offline'));
    vi.spyOn(settingsApi, 'updateSettings').mockResolvedValue({} as any);
    vi.spyOn(settingsApi, 'resetSettings').mockResolvedValue({} as any);
    vi.spyOn(activityApi, 'getFeed').mockResolvedValue({ items: [], hasMore: false, total: 0 });

    let ctx!: ReturnType<typeof useApp>;
    const Harness = () => {
      ctx = useApp();
      return <div data-testid="ready">{String(ctx.isAuthLoading)}</div>;
    };

    render(
      <AppProvider>
        <Harness />
      </AppProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('ready').textContent).toBe('false');
    });

    await act(async () => {
      const loginRes = await ctx.login('tejas@inbox.io', 'admin123');
      expect(loginRes.success).toBe(true);
    });

    const activeUserId = ctx.currentUser.id;
    vi.mocked(authApi.login).mockRejectedValueOnce(new Error('Account switch denied'));
    await act(async () => { await ctx.switchUser('user-2', 'switch-test-fixture'); });
    expect(authApi.login).toHaveBeenCalledTimes(2);
    expect(ctx.currentUser.id).toBe(activeUserId);
    expect(tokenStorage.getToken()).toBe('jwt-new');

    await act(async () => {
      await ctx.createProject({ key: 'NEWP', name: 'New Project', description: '', leadId: 'user-1', memberIds: ['user-1'], status: 'Active' });
    });
    vi.mocked(projectsApi.updateProject).mockRejectedValueOnce(new Error('Edit denied'));
    vi.mocked(projectsApi.deleteProject).mockRejectedValueOnce(new Error('Delete denied'));
    await act(async () => {
      await expect(ctx.updateProject('proj-99', { name: 'Rejected edit' })).rejects.toThrow('Edit denied');
      await expect(ctx.deleteProject('proj-99')).rejects.toThrow('Delete denied');
    });
    expect(ctx.projects.find(project => project.id === 'proj-99')?.name).toBe('New Project');

    await act(async () => {
      ctx.toggleTheme();
      ctx.setThemeMode('system');
      ctx.setTheme('light');

      const created = ctx.createIssue({
        title: 'API Outage',
        description: '502 errors',
        type: 'Bug',
        status: 'Open',
        priority: 'High',
        supportLevel: 'L1',
        reporterId: 'user-1',
        assigneeId: 'user-2',
        projectId: 'proj-1',
        labels: ['infra'],
      });
      ctx.updateIssue(created.id, { status: 'Resolved', priority: 'Highest', assigneeId: 'user-3' });
      ctx.escalateIssue(created.id, 'L2', 'Database deadlock', 'user-2');
      ctx.addComment(created.id, 'Public reply', 'public');
      ctx.addAttachment(created.id, { id: 'att-1', filename: 'trace.log', fileType: 'text/plain', fileSize: 50 });
      ctx.deleteAttachment(created.id, 'att-1');
      ctx.deleteIssue(created.id);

      await ctx.updateProject('proj-99', { name: 'New Project V2' });
      await ctx.deleteProject('proj-99');

      await ctx.createSprint({ projectId: 'proj-1', name: 'Sprint 99', startDate: '2026-12-01', endDate: '2026-12-15', status: 'planned' });
      ctx.updateSprint('sprint-99', { name: 'Sprint 99 Updated' });
      ctx.startSprint('sprint-99');
      ctx.completeSprint('sprint-99');
      ctx.deleteSprint('sprint-99');

      const epicDraft = { projectId: 'proj-1', name: 'Epic 99', description: '', color: '#3b82f6', status: 'To Do' } as const;
      vi.mocked(epicsApi.createEpic).mockRejectedValueOnce(new Error('Create failed'));
      await expect(ctx.createEpic(epicDraft)).resolves.toBeNull();
      await expect(ctx.createEpic(epicDraft)).resolves.toMatchObject({ id: 'epic-99' });
      vi.mocked(epicsApi.updateEpic).mockRejectedValueOnce(new Error('Update failed'));
      await expect(ctx.updateEpic('epic-99', { name: 'Epic 99 V2' })).resolves.toBe(false);
      await expect(ctx.updateEpic('epic-99', { name: 'Epic 99 V2' })).resolves.toBe(true);
      ctx.deleteEpic('epic-99');

      await ctx.addUser({ password: 'creation-test-fixture', name: 'New Dev', email: 'dev@inbox.io', role: 'Developer', department: 'Eng', supportLevels: ['L2'], avatar: '', timezone: 'UTC', status: 'Active' });
      await ctx.updateUser('user-99', { name: 'Updated Dev' });
      expect(await ctx.updateUserPassword('user-99', 'short')).toBe(false);
      expect(await ctx.updateUserPassword('user-99', 'LongValidPass123!')).toBe(true);
      await ctx.deleteUser('user-99');

      await ctx.saveFilter('F99', { status: 'Open' });
      await ctx.updateFilter('flt-99', 'F99 Edit');
      ctx.deleteFilter('flt-99');

      await ctx.markNotificationRead('srv-n1');
      await ctx.markAllNotificationsRead();
      await ctx.updateSettings({ appName: 'Inbox Pro' });
      const previousPolicy = storage.getSettings().rolePageAccess;
      vi.mocked(settingsApi.updateSettings).mockRejectedValueOnce(new Error('Permission denied'));
      expect(await ctx.updateSettings({ rolePageAccess: { issues: ['Admin'] } })).toBeNull();
      expect(storage.getSettings().rolePageAccess).toEqual(previousPolicy);
      await ctx.resetSettings();
      await ctx.logout();
    });

    expect(ctx.isAuthenticated).toBe(false);
  });

  it('handles stale JWT rejection and API failure fallbacks gracefully', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    tokenStorage.setToken('stale-token');

    vi.spyOn(authApi, 'getMe').mockRejectedValue(new Error('Unauthorized'));
    vi.spyOn(authApi, 'login').mockRejectedValue(new Error('Invalid credentials'));
    vi.spyOn(issuesApi, 'createIssue').mockRejectedValue(new Error('Offline'));
    vi.spyOn(issuesApi, 'updateStatus').mockRejectedValue(new Error('Offline'));
    vi.spyOn(issuesApi, 'updateIssue').mockRejectedValue(new Error('Offline'));
    vi.spyOn(issuesApi, 'escalateIssue').mockRejectedValue(new Error('Offline'));
    vi.spyOn(issuesApi, 'addComment').mockRejectedValue(new Error('Offline'));
    vi.spyOn(issuesApi, 'listComments').mockResolvedValue([]);
    vi.spyOn(usersApi, 'listUsers').mockRejectedValue(new Error('Offline'));
    vi.spyOn(notificationsApi, 'getNotifications').mockRejectedValue(new Error('Offline'));
    vi.spyOn(notificationsApi, 'markAsRead').mockRejectedValue(new Error('Offline'));
    vi.spyOn(notificationsApi, 'markAllAsRead').mockRejectedValue(new Error('Offline'));
    vi.spyOn(savedFiltersApi, 'createFilter').mockRejectedValue(new Error('Offline'));
    vi.spyOn(savedFiltersApi, 'updateFilter').mockRejectedValue(new Error('Offline'));
    vi.spyOn(savedFiltersApi, 'deleteFilter').mockRejectedValue(new Error('Offline'));

    let ctx!: ReturnType<typeof useApp>;
    const Harness = () => {
      ctx = useApp();
      return <div data-testid="auth2">{String(ctx.isAuthLoading)}</div>;
    };

    render(
      <AppProvider>
        <Harness />
      </AppProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth2').textContent).toBe('false');
    });
    expect(tokenStorage.getToken()).toBeNull();
    expect(ctx.isAuthenticated).toBe(false);

    await act(async () => {
      const failRes = await ctx.login('bad@inbox.io', 'wrong');
      expect(failRes.success).toBe(false);

      const t = ctx.createIssue({
        title: 'Local fallback ticket',
        description: 'offline test',
        type: 'Task',
        status: 'Open',
        priority: 'Medium',
        supportLevel: 'L1',
        reporterId: 'user-1',
        projectId: 'proj-1',
        labels: [],
      });
      ctx.updateIssue(t.id, { status: 'In Progress' });
      ctx.escalateIssue(t.id, 'L3', 'Critical crash', 'user-2');
      ctx.addComment(t.id, 'Offline note', 'internal');
      await ctx.refreshIssueComments(t.id);
      await ctx.refreshUsers();
      await ctx.refreshNotifications();
      await ctx.saveFilter('Offline Preset', { status: 'Open' });
      await ctx.markAllNotificationsRead();
      ctx.switchUser('user-1', 'switch-test-fixture');
    });

    expect(warnSpy).toHaveBeenCalled();
    expect(errSpy).toHaveBeenCalled();
  });

  it('persists dark theme to backend and preserves local override when backend returns light after 403', async () => {
    tokenStorage.setToken('valid-jwt');
    vi.spyOn(authApi, 'getMe').mockResolvedValue({
      id: 'user-1',
      name: 'Tejas',
      email: 'tejas@inbox.io',
      role: 'Developer',
      department: 'Eng',
      supportLevels: ['L1'],
      avatar: '',
      timezone: 'UTC',
      status: 'Active',
    });
    vi.spyOn(usersApi, 'listUsers').mockResolvedValue([]);
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue([]);
    vi.spyOn(notificationsApi, 'getNotifications').mockResolvedValue([]);
    vi.spyOn(issuesApi, 'listIssues').mockResolvedValue([]);
    vi.spyOn(epicsApi, 'listEpics').mockResolvedValue([]);
    vi.spyOn(sprintsApi, 'listSprints').mockResolvedValue([]);
    vi.spyOn(savedFiltersApi, 'listFilters').mockResolvedValue([]);
    vi.spyOn(activityApi, 'getFeed').mockResolvedValue({ items: [], hasMore: false, total: 0 });
    vi.spyOn(settingsApi, 'getSettings').mockResolvedValue({
      appName: 'Inbox',
      tagline: 'Aligned',
      workspaceName: 'Acme',
      theme: 'light',
      notificationsEnabled: true,
      slaRules: {
        Highest: { responseHours: 1, resolutionHours: 4 },
        High: { responseHours: 2, resolutionHours: 8 },
        Medium: { responseHours: 4, resolutionHours: 24 },
        Low: { responseHours: 8, resolutionHours: 48 },
        Lowest: { responseHours: 24, resolutionHours: 72 },
      },
      notifications: {
        issueAssigned: true,
        commentAdded: true,
        statusChanged: true,
        mention: true,
        sprintStarted: true,
        sprintCompleted: true,
      },
      preferences: {
        defaultIssueView: 'table',
        defaultProjectId: 'proj-1',
        dateFormat: 'YYYY-MM-DD',
        timeFormat: 'HH:mm',
      },
    });
    const updateSpy = vi.spyOn(settingsApi, 'updateSettings').mockRejectedValue(new Error('Forbidden'));

    let ctx!: ReturnType<typeof useApp>;
    const Probe = () => {
      ctx = useApp();
      return <div data-testid="theme">{ctx.theme}</div>;
    };

    const { unmount } = render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('light'));

    await act(async () => {
      ctx.setTheme('dark');
    });

    expect(updateSpy).toHaveBeenCalledWith({ theme: 'dark' });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('inbox_theme_override')).toBe('dark');
    unmount();

    render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('dark'));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('cascades local cleanup on deleteProject and returns null when authenticated createSprint fails', async () => {
    tokenStorage.setToken('valid-jwt');
    vi.spyOn(authApi, 'getMe').mockResolvedValue({
      id: 'u1',
      name: 'Admin',
      email: 'admin@example.test',
      role: 'Admin',
      department: 'Eng',
      supportLevels: ['L1'],
      avatar: '',
      timezone: 'UTC',
      status: 'Active',
    });
    vi.spyOn(usersApi, 'listUsers').mockResolvedValue([]);
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue([
      { id: 'proj-del', key: 'DEL', name: 'Delete Me', description: '', leadId: 'u1', memberIds: ['u1'], status: 'Active', createdDate: new Date().toISOString() },
    ]);
    vi.spyOn(issuesApi, 'listIssues').mockResolvedValue([
      {
        id: 'DEL-1',
        title: 'Orphaned',
        description: '',
        type: 'Bug',
        status: 'Open',
        priority: 'High',
        supportLevel: 'L1',
        reporterId: 'u1',
        projectId: 'proj-del',
        labels: [],
        createdDate: new Date().toISOString(),
        updatedDate: new Date().toISOString(),
        responseSLAHours: 2,
        resolutionSLAHours: 8,
        escalationHistory: [],
        attachments: [],
      },
    ]);
    vi.spyOn(epicsApi, 'listEpics').mockResolvedValue([
      { id: 'e-del', projectId: 'proj-del', name: 'E', description: '', color: '#000', status: 'To Do' },
    ]);
    vi.spyOn(sprintsApi, 'listSprints').mockResolvedValue([
      { id: 's-del', projectId: 'proj-del', name: 'S', startDate: '2026-12-01', endDate: '2026-12-10', status: 'planned' },
    ]);
    vi.spyOn(notificationsApi, 'getNotifications').mockResolvedValue([]);
    vi.spyOn(savedFiltersApi, 'listFilters').mockResolvedValue([]);
    vi.spyOn(activityApi, 'getFeed').mockResolvedValue({ items: [], hasMore: false, total: 0 });
    vi.spyOn(settingsApi, 'getSettings').mockResolvedValue({
      appName: 'Inbox', tagline: '', workspaceName: 'Acme', theme: 'light', notificationsEnabled: true,
      slaRules: { Highest: { responseHours: 1, resolutionHours: 4 }, High: { responseHours: 2, resolutionHours: 8 }, Medium: { responseHours: 4, resolutionHours: 24 }, Low: { responseHours: 8, resolutionHours: 48 }, Lowest: { responseHours: 24, resolutionHours: 72 } },
      notifications: { issueAssigned: true, commentAdded: true, statusChanged: true, mention: true, sprintStarted: true, sprintCompleted: true },
      preferences: { defaultIssueView: 'table', defaultProjectId: 'proj-del', dateFormat: 'YYYY-MM-DD', timeFormat: '12-hour' },
    });
    vi.spyOn(projectsApi, 'deleteProject').mockResolvedValue({ message: 'Deleted' });
    vi.spyOn(sprintsApi, 'createSprint').mockRejectedValueOnce(new Error('Validation failed'));

    let ctx!: ReturnType<typeof useApp>;
    const Probe = () => {
      ctx = useApp();
      return <div data-testid="counts">{`${ctx.projects.length}:${ctx.issues.length}:${ctx.sprints.length}:${ctx.epics.length}`}</div>;
    };

    render(<AppProvider><Probe /></AppProvider>);
    await waitFor(() => expect(screen.getByTestId('counts').textContent).toBe('1:1:1:1'));

    let failedSprint: any;
    await act(async () => {
      failedSprint = await ctx.createSprint({
        projectId: 'proj-del', name: 'Bad', startDate: '2026-12-01', endDate: '2026-12-02', status: 'planned',
      });
    });
    expect(failedSprint).toBeNull();

    await act(async () => {
      await ctx.deleteProject('proj-del');
    });
    expect(screen.getByTestId('counts').textContent).toBe('0:0:0:0');
  });
});
