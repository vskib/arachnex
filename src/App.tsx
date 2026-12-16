import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { useAuthListener } from '@/hooks/useAuth'
import { RESET_PATH } from '@/services/passwordReset'
import { isSupabaseConfigured } from '@/services/supabase'
import { AppLayout } from '@/layouts/AppLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { GuestRoute, ProtectedRoute } from '@/routes/ProtectedRoute'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { UpdatePrompt } from '@/components/ui/UpdatePrompt'
import { AppUpdateProvider } from '@/components/app/AppUpdateProvider'
import Login from '@/pages/Login'
import ForgotPassword from '@/pages/ForgotPassword'
import ResetPassword from '@/pages/ResetPassword'
import Register from '@/pages/Register'
import Terms from '@/pages/Terms'
import Privacy from '@/pages/Privacy'
import Circle from '@/pages/Circle'
import Activity from '@/pages/Activity'
import SOS from '@/pages/SOS'
import Profile from '@/pages/Profile'
import AcceptInvitation from '@/pages/AcceptInvitation'
import NotFound from '@/pages/NotFound'
import SetupRequired from '@/pages/SetupRequired'
import { LoadingScreen } from '@/components/brand/LoadingScreen'

// MapLibre is large; load it only when the Tracker is opened.
const Tracker = lazy(() => import('@/pages/Tracker'))

export default function App() {
  useAuthListener()

  return (
    <ErrorBoundary>
      <AppUpdateProvider>
        {!isSupabaseConfigured ? (
          <SetupRequired />
        ) : (
          <BrowserRouter>
            <Routes>
              <Route element={<GuestRoute />}>
                <Route element={<AuthLayout />}>
                  <Route path="/login" element={<Login />} />
                  <Route path="/register" element={<Register />} />
                  <Route path="/forgot-password" element={<ForgotPassword />} />
                </Route>
              </Route>

              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />

              {/* Works signed in or out: the link may be for another account. */}
              <Route element={<AuthLayout />}>
                <Route path={RESET_PATH} element={<ResetPassword />} />
              </Route>
    
              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route
                    index
                    element={
                      <Suspense fallback={<LoadingScreen label="Loading map" />}>
                        <Tracker />
                      </Suspense>
                    }
                  />
                  <Route path="/circle" element={<Circle />} />
                  <Route path="/activity" element={<Activity />} />
                  <Route path="/sos" element={<SOS />} />
                  <Route path="/profile/:section?" element={<Profile />} />
                  <Route path="/invite" element={<AcceptInvitation />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Route>
            </Routes>
            <UpdatePrompt />
          </BrowserRouter>
        )}
      </AppUpdateProvider>
    </ErrorBoundary>
  )
}
