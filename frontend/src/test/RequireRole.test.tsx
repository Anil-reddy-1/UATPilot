/**
 * RequireRole Component Tests (Prompt 7)
 * Tests role-based authorization wrapper that prevents unauthorized access
 * 
 * CRITICAL: This component is the UI enforcement of role-based access control
 * Any bug here could allow users to bypass authorization checks
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { RequireRole } from '../components/RequireRole';
import * as AuthContext from '../context/AuthContext';
import type { User } from 'firebase/auth';

// Typed builders for partial auth state (the component only reads a few fields).
type AuthValue = ReturnType<typeof AuthContext.useAuth>;
type Profile = NonNullable<AuthValue['profile']>;
const authValue = (value: Partial<AuthValue>) => value as AuthValue;
const profileOf = (profile: Partial<Profile>) => profile as Profile;
const firebaseUserOf = (user: Partial<User>) => user as User;

// Mock the AuthContext
vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

// Mock Navigate component from react-router-dom
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    Navigate: ({ to }: { to: string }) => <div data-testid="navigate-to">{to}</div>,
  };
});

describe('RequireRole Component', () => {
  const mockUseAuth = vi.mocked(AuthContext.useAuth);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderWithRouter = (component: React.ReactElement) => {
    return render(<BrowserRouter>{component}</BrowserRouter>);
  };

  describe('Loading State', () => {
    it('should show loading spinner while auth is loading', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: null,
        profile: null,
        loading: true,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['pm_ba']}>
          <div>Protected Content</div>
        </RequireRole>
      );

      expect(screen.getByText(/loading/i)).toBeInTheDocument();
      expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
    });
  });

  describe('Unauthenticated User', () => {
    it('should redirect to login when user is not authenticated', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: null,
        profile: null,
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['pm_ba']}>
          <div>Protected Content</div>
        </RequireRole>
      );

      expect(screen.getByTestId('navigate-to')).toHaveTextContent('/login');
      expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
    });
  });

  describe('Error State', () => {
    it('should show error screen when backend sync fails', () => {
      const mockSignOut = vi.fn();
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'test-uid' }),
        profile: null,
        loading: false,
        error: 'Failed to sync user profile with backend',
        signOut: mockSignOut,
      }));

      renderWithRouter(
        <RequireRole roles={['pm_ba']}>
          <div>Protected Content</div>
        </RequireRole>
      );

      expect(screen.getByText(/account setup failed/i)).toBeInTheDocument();
      expect(screen.getByText(/failed to sync user profile/i)).toBeInTheDocument();
      expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
    });
  });

  describe('Profile Syncing State', () => {
    it('should show "setting up account" when authenticated but profile not yet loaded', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'test-uid', email: 'test@example.com' }),
        profile: null,
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['pm_ba']}>
          <div>Protected Content</div>
        </RequireRole>
      );

      expect(screen.getByText(/setting up your account/i)).toBeInTheDocument();
      expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
    });
  });

  describe('Role Authorization - Single Role', () => {
    it('should render children when user has required role', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'pm-uid' }),
        profile: profileOf({
          id: 'pm-id',
          email: 'pm@test.com',
          role: 'pm_ba',
          displayName: 'PM User',
        }),
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['pm_ba']}>
          <div>Protected Content</div>
        </RequireRole>
      );

      expect(screen.getByText('Protected Content')).toBeInTheDocument();
      expect(screen.queryByTestId('navigate-to')).not.toBeInTheDocument();
    });

    it('should redirect to unauthorized when user lacks required role', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'user-uid' }),
        profile: profileOf({
          id: 'user-id',
          email: 'user@test.com',
          role: 'business_user',
          displayName: 'Business User',
        }),
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['pm_ba']}>
          <div>Protected Content</div>
        </RequireRole>
      );

      expect(screen.getByTestId('navigate-to')).toHaveTextContent('/unauthorized');
      expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
    });
  });

  describe('Role Authorization - Multiple Roles', () => {
    it('should render children when user has one of multiple allowed roles (pm_ba)', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'pm-uid' }),
        profile: profileOf({
          id: 'pm-id',
          email: 'pm@test.com',
          role: 'pm_ba',
        }),
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['pm_ba', 'admin']}>
          <div>Admin or PM Content</div>
        </RequireRole>
      );

      expect(screen.getByText('Admin or PM Content')).toBeInTheDocument();
    });

    it('should render children when user has one of multiple allowed roles (admin)', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'admin-uid' }),
        profile: profileOf({
          id: 'admin-id',
          email: 'admin@test.com',
          role: 'admin',
        }),
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['pm_ba', 'admin']}>
          <div>Admin or PM Content</div>
        </RequireRole>
      );

      expect(screen.getByText('Admin or PM Content')).toBeInTheDocument();
    });

    it('should redirect when user does not have any of the required roles', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'user-uid' }),
        profile: profileOf({
          id: 'user-id',
          email: 'user@test.com',
          role: 'business_user',
        }),
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['pm_ba', 'admin']}>
          <div>Admin or PM Content</div>
        </RequireRole>
      );

      expect(screen.getByTestId('navigate-to')).toHaveTextContent('/unauthorized');
      expect(screen.queryByText('Admin or PM Content')).not.toBeInTheDocument();
    });
  });

  describe('BR-002 Critical Test: Business Owner Sign-Off Approval', () => {
    it('should allow business_owner to access sign-off approval page', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'bo-uid' }),
        profile: profileOf({
          id: 'bo-id',
          email: 'bo@test.com',
          role: 'business_owner',
        }),
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['business_owner']}>
          <div>Sign-Off Approval Page</div>
        </RequireRole>
      );

      expect(screen.getByText('Sign-Off Approval Page')).toBeInTheDocument();
    });

    it('should block pm_ba from accessing business_owner-only pages', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'pm-uid' }),
        profile: profileOf({
          id: 'pm-id',
          email: 'pm@test.com',
          role: 'pm_ba',
        }),
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['business_owner']}>
          <div>Sign-Off Approval Page</div>
        </RequireRole>
      );

      expect(screen.getByTestId('navigate-to')).toHaveTextContent('/unauthorized');
      expect(screen.queryByText('Sign-Off Approval Page')).not.toBeInTheDocument();
    });

    it('should block admin from accessing business_owner-only pages (NO admin override)', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'admin-uid' }),
        profile: profileOf({
          id: 'admin-id',
          email: 'admin@test.com',
          role: 'admin',
        }),
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['business_owner']}>
          <div>Sign-Off Approval Page</div>
        </RequireRole>
      );

      expect(screen.getByTestId('navigate-to')).toHaveTextContent('/unauthorized');
      expect(screen.queryByText('Sign-Off Approval Page')).not.toBeInTheDocument();
    });

    it('should block business_user from accessing business_owner-only pages', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'user-uid' }),
        profile: profileOf({
          id: 'user-id',
          email: 'user@test.com',
          role: 'business_user',
        }),
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={['business_owner']}>
          <div>Sign-Off Approval Page</div>
        </RequireRole>
      );

      expect(screen.getByTestId('navigate-to')).toHaveTextContent('/unauthorized');
    });
  });

  describe('All Role Types', () => {
    const allRoles: Array<'business_user' | 'pm_ba' | 'business_owner' | 'admin'> = [
      'business_user',
      'pm_ba',
      'business_owner',
      'admin',
    ];

    allRoles.forEach((role) => {
      it(`should allow ${role} to access page requiring their role`, () => {
        mockUseAuth.mockReturnValue(authValue({
          firebaseUser: firebaseUserOf({ uid: `${role}-uid` }),
          profile: profileOf({
            id: `${role}-id`,
            email: `${role}@test.com`,
            role,
          }),
          loading: false,
          error: null,
          signOut: vi.fn(),
        }));

        renderWithRouter(
          <RequireRole roles={[role]}>
            <div>{role} Content</div>
          </RequireRole>
        );

        expect(screen.getByText(`${role} Content`)).toBeInTheDocument();
      });
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty roles array (should always block)', () => {
      mockUseAuth.mockReturnValue(authValue({
        firebaseUser: firebaseUserOf({ uid: 'user-uid' }),
        profile: profileOf({
          id: 'user-id',
          email: 'user@test.com',
          role: 'admin',
        }),
        loading: false,
        error: null,
        signOut: vi.fn(),
      }));

      renderWithRouter(
        <RequireRole roles={[]}>
          <div>Protected Content</div>
        </RequireRole>
      );

      expect(screen.getByTestId('navigate-to')).toHaveTextContent('/unauthorized');
      expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
    });
  });
});
