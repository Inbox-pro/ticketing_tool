import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from './LoginPage';

const mockNavigate = vi.fn();
const mockLogin = vi.fn();

vi.mock('react-router-dom', async (orig) => {
  const actual = await orig<typeof import('react-router-dom')>();
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    login: mockLogin,
    users: [
      { id: 'user-1', name: 'Tejas Admin', email: 'tejas@inbox.GoldMine.io', role: 'Admin', password: 'admin123' },
      { id: 'user-2', name: 'Rahul Support', email: 'rahul.s@inbox.GoldMine.io', role: 'Support Agent', password: 'support123' },
    ],
  }),
}));

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows validation/auth error on failed login and navigates to / on success', async () => {
    const { container } = render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    const emailInput = screen.getByRole('textbox', { name: 'Work email or user ID' }) as HTMLInputElement;
    const pwdInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    const form = emailInput.closest('form')!;

    expect(emailInput.value).toBe('');
    expect(pwdInput.value).toBe('');
    expect(screen.queryByText('Quick Demo Accounts')).toBeNull();

    mockLogin.mockResolvedValueOnce({ success: false, error: 'Invalid credentials' });
    fireEvent.change(emailInput, { target: { value: 'tejas@inbox.GoldMine.io' } });
    fireEvent.change(pwdInput, { target: { value: 'wrong' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(screen.getByText('Invalid credentials')).toBeTruthy();
    });

    fireEvent.change(emailInput, { target: { value: '' } });
    fireEvent.submit(form);
    expect(screen.getByText(/Please enter your email/i)).toBeTruthy();

    fireEvent.change(emailInput, { target: { value: 'tejas@inbox.GoldMine.io' } });
    fireEvent.change(pwdInput, { target: { value: '' } });
    fireEvent.submit(form);
    expect(screen.getByText(/Please enter your password/i)).toBeTruthy();
    mockLogin.mockResolvedValueOnce({ success: true });
    const toggleBtn = pwdInput.parentElement?.querySelector('button[type="button"]') as HTMLButtonElement;
    fireEvent.click(toggleBtn);
    expect(pwdInput.type).toBe('text');

    fireEvent.change(pwdInput, { target: { value: 'admin123' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/', { replace: true });
    });
  });

  it('accepts a user ID and restores the full requested location', async () => {
    const from = { pathname: '/team', search: '?q=support', hash: '#members' };
    mockLogin.mockResolvedValueOnce({ success: true });
    const { container } = render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from } }]}>
        <LoginPage />
      </MemoryRouter>,
    );
    const identifier = screen.getByRole('textbox', { name: 'Work email or user ID' });
    fireEvent.change(identifier, { target: { value: 'user-test' } });
    fireEvent.change(container.querySelector('input[type="password"]')!, { target: { value: 'fixture-only' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => expect(mockLogin).toHaveBeenCalledWith('user-test', 'fixture-only'));
    expect(mockNavigate).toHaveBeenCalledWith(from, { replace: true });
  });
});
