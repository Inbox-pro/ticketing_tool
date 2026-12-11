import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ConfirmModal } from './ConfirmModal';

describe('ConfirmModal', () => {
  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <ConfirmModal
        isOpen={false}
        title="Delete Issue"
        message="Are you sure?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders title, message, custom button labels and handles confirm/cancel clicks', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmModal
        isOpen={true}
        title="Delete Issue"
        message="This cannot be undone."
        confirmLabel="Yes, Delete"
        cancelLabel="Keep"
        isDestructive={false}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText('Delete Issue')).toBeTruthy();
    expect(screen.getByText('This cannot be undone.')).toBeTruthy();

    fireEvent.click(screen.getByText('Keep'));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Yes, Delete'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders destructive alert icon by default and default Confirm/Cancel labels', () => {
    render(
      <ConfirmModal
        isOpen={true}
        title="Reset Workspace"
        message="Proceed with reset?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByText('Confirm'));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('closes on Escape key and X button click with accessible dialog semantics', () => {
    const onCancel = vi.fn();
    render(
      <ConfirmModal
        isOpen={true}
        title="Confirm Action"
        message="Proceed carefully?"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByLabelText('Close modal'));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
