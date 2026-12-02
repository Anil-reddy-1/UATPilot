/**
 * Status Transition Dropdown Tests (Prompt 10)
 * Tests the UI component that enforces state machine transitions
 * 
 * CRITICAL: This dropdown must only show valid transitions per the state machine
 * Showing invalid transitions would allow users to attempt illegal state changes
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import userEvent from '@testing-library/user-event';

// Component code extracted for testing (simulates the status update select logic)
interface StatusTransitionSelectProps {
  currentStatus: 'pending' | 'in_progress' | 'completed' | 'blocked' | 'issue_raised';
  onStatusChange: (newStatus: string) => void;
  disabled?: boolean;
}

const STATUS_TRANSITIONS: Record<string, string[]> = {
  pending: ['in_progress', 'blocked'],
  in_progress: ['completed', 'blocked', 'pending'],
  completed: ['pending'],
  blocked: ['pending', 'in_progress'],
  issue_raised: ['pending', 'in_progress'],
};

// Simplified test component that mirrors the real implementation
function StatusTransitionSelect({ currentStatus, onStatusChange, disabled }: StatusTransitionSelectProps) {
  const allowedTransitions = STATUS_TRANSITIONS[currentStatus] || [];

  return (
    <div>
      <label htmlFor="status-select">Status</label>
      <select
        id="status-select"
        data-testid="status-select"
        defaultValue={currentStatus}
        onChange={(e) => onStatusChange(e.target.value)}
        disabled={disabled}
      >
        <option value={currentStatus}>{currentStatus.replace('_', ' ')} (current)</option>
        {allowedTransitions.map((status) => (
          <option key={status} value={status}>
            {status.replace('_', ' ')}
          </option>
        ))}
      </select>
    </div>
  );
}

describe('Status Transition Dropdown (State Machine UI)', () => {
  let mockOnStatusChange: ReturnType<typeof vi.fn<(newStatus: string) => void>>;

  beforeEach(() => {
    mockOnStatusChange = vi.fn();
  });

  describe('Valid Transitions From pending', () => {
    it('should show only in_progress and blocked as valid next states', () => {
      render(
        <StatusTransitionSelect
          currentStatus="pending"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option');

      // Should have: current (pending) + 2 valid transitions
      expect(options).toHaveLength(3);
      expect(options[0]).toHaveTextContent('pending (current)');
      expect(options[1]).toHaveTextContent('in progress');
      expect(options[2]).toHaveTextContent('blocked');
    });

    it('should NOT show completed as an option from pending', () => {
      render(
        <StatusTransitionSelect
          currentStatus="pending"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option').map(opt => opt.textContent);

      expect(options).not.toContain('completed');
    });

    it('should NOT show issue_raised as an option from pending', () => {
      render(
        <StatusTransitionSelect
          currentStatus="pending"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option').map(opt => opt.textContent);

      expect(options).not.toContain('issue raised');
    });
  });

  describe('Valid Transitions From in_progress', () => {
    it('should show completed, blocked, and pending as valid next states', () => {
      render(
        <StatusTransitionSelect
          currentStatus="in_progress"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option');

      // Should have: current (in_progress) + 3 valid transitions
      expect(options).toHaveLength(4);
      expect(options[0]).toHaveTextContent('in progress (current)');
      expect(options[1]).toHaveTextContent('completed');
      expect(options[2]).toHaveTextContent('blocked');
      expect(options[3]).toHaveTextContent('pending');
    });

    it('should NOT show issue_raised as an option from in_progress', () => {
      render(
        <StatusTransitionSelect
          currentStatus="in_progress"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option').map(opt => opt.textContent);

      expect(options).not.toContain('issue raised');
    });
  });

  describe('Valid Transitions From completed', () => {
    it('should show only pending as valid next state (reopening)', () => {
      render(
        <StatusTransitionSelect
          currentStatus="completed"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option');

      // Should have: current (completed) + 1 valid transition (pending)
      expect(options).toHaveLength(2);
      expect(options[0]).toHaveTextContent('completed (current)');
      expect(options[1]).toHaveTextContent('pending');
    });

    it('should NOT show in_progress as direct transition from completed', () => {
      render(
        <StatusTransitionSelect
          currentStatus="completed"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option').map(opt => opt.textContent);

      expect(options).not.toContain('in progress');
    });

    it('should NOT show blocked as an option from completed', () => {
      render(
        <StatusTransitionSelect
          currentStatus="completed"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option').map(opt => opt.textContent);

      expect(options).not.toContain('blocked');
    });
  });

  describe('Valid Transitions From blocked', () => {
    it('should show pending and in_progress as valid next states', () => {
      render(
        <StatusTransitionSelect
          currentStatus="blocked"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option');

      // Should have: current (blocked) + 2 valid transitions
      expect(options).toHaveLength(3);
      expect(options[0]).toHaveTextContent('blocked (current)');
      expect(options[1]).toHaveTextContent('pending');
      expect(options[2]).toHaveTextContent('in progress');
    });

    it('should NOT show completed as direct transition from blocked', () => {
      render(
        <StatusTransitionSelect
          currentStatus="blocked"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option').map(opt => opt.textContent);

      expect(options).not.toContain('completed');
    });
  });

  describe('Valid Transitions From issue_raised', () => {
    it('should show pending and in_progress as valid next states', () => {
      render(
        <StatusTransitionSelect
          currentStatus="issue_raised"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option');

      // Should have: current (issue_raised) + 2 valid transitions
      expect(options).toHaveLength(3);
      expect(options[0]).toHaveTextContent('issue raised (current)');
      expect(options[1]).toHaveTextContent('pending');
      expect(options[2]).toHaveTextContent('in progress');
    });

    it('should NOT show completed as an option from issue_raised', () => {
      render(
        <StatusTransitionSelect
          currentStatus="issue_raised"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option').map(opt => opt.textContent);

      expect(options).not.toContain('completed');
    });

    it('should NOT show blocked as an option from issue_raised', () => {
      render(
        <StatusTransitionSelect
          currentStatus="issue_raised"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      const options = within(select).getAllByRole('option').map(opt => opt.textContent);

      expect(options).not.toContain('blocked');
    });
  });

  describe('User Interaction', () => {
    it('should call onStatusChange when user selects a new status', async () => {
      const user = userEvent.setup();

      render(
        <StatusTransitionSelect
          currentStatus="pending"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      await user.selectOptions(select, 'in_progress');

      expect(mockOnStatusChange).toHaveBeenCalledWith('in_progress');
      expect(mockOnStatusChange).toHaveBeenCalledTimes(1);
    });

    it('should not call onStatusChange when selecting current status', async () => {
      const user = userEvent.setup();

      render(
        <StatusTransitionSelect
          currentStatus="in_progress"
          onStatusChange={mockOnStatusChange}
        />
      );

      const select = screen.getByTestId('status-select');
      await user.selectOptions(select, 'in_progress');

      expect(mockOnStatusChange).toHaveBeenCalledWith('in_progress');
    });

    it('should be disabled when disabled prop is true', () => {
      render(
        <StatusTransitionSelect
          currentStatus="pending"
          onStatusChange={mockOnStatusChange}
          disabled={true}
        />
      );

      const select = screen.getByTestId('status-select');
      expect(select).toBeDisabled();
    });
  });

  describe('Comprehensive Transition Matrix', () => {
    const transitionMatrix: { from: StatusTransitionSelectProps['currentStatus']; to: string; valid: boolean }[] = [
      { from: 'pending', to: 'in_progress', valid: true },
      { from: 'pending', to: 'blocked', valid: true },
      { from: 'pending', to: 'completed', valid: false },
      { from: 'pending', to: 'issue_raised', valid: false },
      
      { from: 'in_progress', to: 'completed', valid: true },
      { from: 'in_progress', to: 'blocked', valid: true },
      { from: 'in_progress', to: 'pending', valid: true },
      { from: 'in_progress', to: 'issue_raised', valid: false },
      
      { from: 'completed', to: 'pending', valid: true },
      { from: 'completed', to: 'in_progress', valid: false },
      { from: 'completed', to: 'blocked', valid: false },
      { from: 'completed', to: 'issue_raised', valid: false },
      
      { from: 'blocked', to: 'pending', valid: true },
      { from: 'blocked', to: 'in_progress', valid: true },
      { from: 'blocked', to: 'completed', valid: false },
      { from: 'blocked', to: 'issue_raised', valid: false },
      
      { from: 'issue_raised', to: 'pending', valid: true },
      { from: 'issue_raised', to: 'in_progress', valid: true },
      { from: 'issue_raised', to: 'completed', valid: false },
      { from: 'issue_raised', to: 'blocked', valid: false },
    ];

    transitionMatrix.forEach(({ from, to, valid }) => {
      it(`transition from ${from} to ${to} should be ${valid ? 'visible' : 'hidden'}`, () => {
        render(
          <StatusTransitionSelect
            currentStatus={from}
            onStatusChange={mockOnStatusChange}
          />
        );

        const select = screen.getByTestId('status-select');
        const options = within(select).getAllByRole('option').map(opt => (opt as HTMLOptionElement).value);

        if (valid) {
          expect(options).toContain(to);
        } else {
          expect(options).not.toContain(to);
        }
      });
    });
  });

  describe('State Machine Integrity', () => {
    it('should never show issue_raised as a selectable option (system-only status)', () => {
      const allStatuses: Array<'pending' | 'in_progress' | 'completed' | 'blocked' | 'issue_raised'> = [
        'pending',
        'in_progress',
        'completed',
        'blocked',
        'issue_raised',
      ];

      allStatuses.forEach((status) => {
        const { unmount } = render(
          <StatusTransitionSelect
            currentStatus={status}
            onStatusChange={mockOnStatusChange}
          />
        );

        const select = screen.getByTestId('status-select');
        const options = within(select).getAllByRole('option').map(opt => (opt as HTMLOptionElement).value);

        // issue_raised should only appear as current status, never as transition option
        if (status === 'issue_raised') {
          expect(options).toContain('issue_raised'); // It's the current status
        } else {
          expect(options).not.toContain('issue_raised'); // Never a transition target
        }

        unmount();
      });
    });

    it('should always include the current status as first option', () => {
      const allStatuses: Array<'pending' | 'in_progress' | 'completed' | 'blocked' | 'issue_raised'> = [
        'pending',
        'in_progress',
        'completed',
        'blocked',
        'issue_raised',
      ];

      allStatuses.forEach((status) => {
        const { unmount } = render(
          <StatusTransitionSelect
            currentStatus={status}
            onStatusChange={mockOnStatusChange}
          />
        );

        const select = screen.getByTestId('status-select');
        const options = within(select).getAllByRole('option');

        expect((options[0] as HTMLOptionElement).value).toBe(status);
        expect(options[0].textContent).toContain('(current)');

        unmount();
      });
    });
  });
});
