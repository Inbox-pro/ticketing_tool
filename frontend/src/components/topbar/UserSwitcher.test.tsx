import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UserSwitcher } from './UserSwitcher';

const mockNavigate = vi.fn();
const mockSwitchUser = vi.fn();
const mockResetAllData = vi.fn();
const mockLogout = vi.fn();

vi.mock('react-router-dom', async (orig) => {
  const actual = await orig<typeof import('react-router-dom')>();
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('../../context/AppContext', () => ({
  useApp: () => ({
    users: [
      { id: 'u1', name: 'Tejas Admin', email: 'tejas@inbox.io', role: 'Admin', supportLevels: ['L1', 'L2'], avatar: '' },
      { id: 'u2', name: 'Riya Dev', email: 'riya@inbox.io', role: 'Developer', supportLevels: ['L2'], avatar: '' },
    ],
    currentUser: { id: 'u1', name: 'Tejas Admin', email: 'tejas@inbox.io', role: 'Admin', supportLevels: ['L1', 'L2'], avatar: '' },
    switchUser: mockSwitchUser,
    resetAllData: mockResetAllData,
    logout: mockLogout,
  }),
}));

describe('UserSwitcher', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requires the selected account password before switching and supports navigation and logout', async () => {
    mockSwitchUser.mockResolvedValue(true);
    render(
      <MemoryRouter>
        <UserSwitcher />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTitle('Switch active user / view profile'));
    expect(screen.getByText('Switch Active User')).toBeTruthy();

    fireEvent.click(screen.getByText('Riya Dev'));
    expect(mockSwitchUser).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Password for Riya Dev'), { target: { value: 'switch-test-fixture' } });
    fireEvent.click(screen.getByRole('button', { name: 'Switch account' }));
    expect(mockSwitchUser).toHaveBeenCalledWith('u2', 'switch-test-fixture');
    await screen.findByText('Riya Dev');

    // Test navigation and logout
    fireEvent.click(screen.getByText('My Profile & Stats'));
    expect(mockNavigate).toHaveBeenCalledWith('/profile');

    fireEvent.click(screen.getByTitle('Switch active user / view profile'));
    fireEvent.click(screen.getByText('Sign Out Session'));
    expect(mockLogout).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/login');

    // Reset data with confirm
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByTitle('Switch active user / view profile'));
    fireEvent.click(screen.getByText('Reset Data to Default'));
    expect(mockResetAllData).toHaveBeenCalled();
  });
});
