import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom';
import { AuthProvider, useAuth } from '../lib/auth';
import { AppLayout } from '../components/Layout';
import { ProtectedRoute, PublicOnlyRoute } from '../components/RouteGuards';

// Client pages
import { DashboardPage } from '../pages/client/DashboardPage';
import { DogsPage } from '../pages/client/DogsPage';
import { DogDetailPage } from '../pages/client/DogDetailPage';
import { CalendarPage } from '../pages/client/CalendarPage';
import { BlogListPage } from '../pages/client/BlogListPage';
import { BlogPostPage } from '../pages/client/BlogPostPage';
import { ProfilePage } from '../pages/client/ProfilePage';

// Auth pages
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { ChangePasswordPage } from '../pages/auth/ChangePasswordPage';

// Admin pages
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminSchedulePage } from '../pages/admin/AdminSchedulePage';
import { AdminClientsPage } from '../pages/admin/AdminClientsPage';
import { AdminBlogPage } from '../pages/admin/AdminBlogPage';
import { AdminSettingsPage } from '../pages/admin/AdminSettingsPage';

function RequireChangePassword() {
  const { user } = useAuth();
  if (user?.mustChangePassword) return <Outlet />;
  return <Navigate to={user?.role === 'ADMIN' ? '/admin' : '/dashboard'} replace />;
}

const router = createBrowserRouter([
  // Public blog (landing)
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <BlogListPage /> },
      { path: '/blog', element: <Navigate to="/" replace /> },
      { path: '/blog/:slug', element: <BlogPostPage /> },
    ],
  },
  // Auth routes (public only)
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },
  // Force password change
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <RequireChangePassword />,
        children: [
          { path: '/change-password', element: <ChangePasswordPage /> },
        ],
      },
    ],
  },
  // Client routes (authenticated users)
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/dogs', element: <DogsPage /> },
          { path: '/dogs/:id', element: <DogDetailPage /> },
          { path: '/calendar', element: <CalendarPage /> },
          { path: '/profile', element: <ProfilePage /> },
        ],
      },
    ],
  },
  // Admin routes (authenticated, ADMIN only)
  {
    element: <ProtectedRoute area="admin" />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/admin', element: <AdminDashboardPage /> },
          { path: '/admin/schedule', element: <AdminSchedulePage /> },
          { path: '/admin/clients', element: <AdminClientsPage /> },
          { path: '/admin/blog', element: <AdminBlogPage /> },
          { path: '/admin/settings', element: <AdminSettingsPage /> },
        ],
      },
    ],
  },
  // Catch-all: redirect to home
  { path: '*', element: <Navigate to="/" replace /> },
]);

export function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
