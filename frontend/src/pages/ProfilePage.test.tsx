import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProfilePage } from './ProfilePage';
import { usersApi } from '../services/api';
import type { SupportLevel } from '../types';

const mockUpdateUser = vi.fn();
const mockAddToast = vi.fn();
let supportLevels: SupportLevel[];
let role: string;

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    currentUser: {
      id: 'u1',
      name: 'Tejas Admin',
      email: 'tejas@inbox.io',
      role,
      avatar: '',
      supportLevels,
      department: 'Engineering',
      timezone: 'UTC',
      status: 'Active',
    },
    setCurrentUser: vi.fn(),
    updateUser: mockUpdateUser,
    issues: [
      {
        id: 'INB-1',
        assigneeId: 'u1',
        status: 'Resolved',
        createdDate: new Date().toISOString(),
        updatedDate: new Date().toISOString(),
        resolvedAt: new Date().toISOString(),
        responseSLAHours: 2,
        resolutionSLAHours: 8,
      },
    ],
    addToast: mockAddToast,
  }),
}));

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUpdateUser.mockReset().mockResolvedValue({});
    supportLevels = ['L1', 'L2'];
    role = 'Admin';
  });

  it('sends only the name when an Admin with no tiers edits their name', () => {
    supportLevels = [];
    render(<ProfilePage />);

    fireEvent.change(screen.getByDisplayValue('Tejas Admin'), { target: { value: 'Tejas Updated' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update Profile' }));

    expect(mockUpdateUser).toHaveBeenCalledWith('u1', { name: 'Tejas Updated' });
  });

  it('keeps the role and assigned tiers read-only for a Support Agent', () => {
    supportLevels = ['L1'];
    role = 'Support Agent';
    render(<ProfilePage />);

    expect(screen.getByDisplayValue('Support Agent')).toHaveProperty('readOnly', true);
    expect(screen.getByRole('button', { name: 'L3 Support Tier' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'L3 Support Tier' }));
    fireEvent.change(screen.getByDisplayValue('Tejas Admin'), { target: { value: 'Updated Agent' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update Profile' }));

    expect(mockUpdateUser).toHaveBeenCalledWith('u1', { name: 'Updated Agent' });
  });

  it('updates profile and validates/submits password change', async () => {
    mockUpdateUser.mockResolvedValue({});
    vi.spyOn(usersApi, 'changePassword').mockResolvedValue({ message: 'Password updated' });

    const { container } = render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>,
    );

    expect(screen.getByDisplayValue('Tejas Admin')).toBeTruthy();

    const nameInput = screen.getByDisplayValue('Tejas Admin');
    fireEvent.change(nameInput, { target: { value: 'Tejas Updated' } });
    fireEvent.submit(nameInput.closest('form')!);
    await waitFor(() => {
      expect(mockUpdateUser).toHaveBeenCalledWith('u1', expect.objectContaining({ name: 'Tejas Updated' }));
    });

    const pwdInputs = container.querySelectorAll('input[type="password"]');
    expect(pwdInputs.length).toBeGreaterThanOrEqual(3);
    fireEvent.change(pwdInputs[0], { target: { value: 'OldPass123!' } });
    fireEvent.change(pwdInputs[1], { target: { value: 'NewStrong123!' } });
    fireEvent.change(pwdInputs[2], { target: { value: 'NewStrong123!' } });
    fireEvent.submit(pwdInputs[0].closest('form')!);

    await waitFor(() => {
      expect(usersApi.changePassword).toHaveBeenCalledWith('u1', 'NewStrong123!', 'OldPass123!');
    });
  });
});
