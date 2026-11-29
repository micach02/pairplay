import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import PublicLayout from '@/components/layout/PublicLayout'
import AuthLayout from '@/components/layout/AuthLayout'
import AppLayout from '@/components/layout/AppLayout'
import { PageLoader } from '@/components/common/Display'
import { GuestOnly, RequireAdmin, RequireAuth } from '@/routes/guards'

// Route-level code splitting keeps the first load small.
const Landing = lazy(() => import('@/pages/public/Landing'))
const About = lazy(() => import('@/pages/public/About'))
const HowItWorks = lazy(() => import('@/pages/public/HowItWorks'))
const Privacy = lazy(() => import('@/pages/public/Privacy'))
const Terms = lazy(() => import('@/pages/public/Terms'))
import NotFound from '@/pages/public/NotFound'

const Login = lazy(() => import('@/pages/auth/Login'))
const Register = lazy(() => import('@/pages/auth/Register'))
const ForgotPassword = lazy(() => import('@/pages/auth/ForgotPassword'))
const ResetPassword = lazy(() => import('@/pages/auth/ResetPassword'))

const Dashboard = lazy(() => import('@/pages/dashboard/Dashboard'))
const Pair = lazy(() => import('@/pages/dashboard/Pair'))
const JoinCouple = lazy(() => import('@/pages/dashboard/JoinCouple'))
const Notifications = lazy(() => import('@/pages/dashboard/Notifications'))
const Favorites = lazy(() => import('@/pages/dashboard/Favorites'))

const GamesLibrary = lazy(() => import('@/pages/games/GamesLibrary'))
const GameDetails = lazy(() => import('@/pages/games/GameDetails'))
const GameRoom = lazy(() => import('@/pages/games/GameRoom'))
const GameResults = lazy(() => import('@/pages/games/GameResults'))

const DailyQuestions = lazy(() => import('@/pages/challenges/DailyQuestions'))
const Challenges = lazy(() => import('@/pages/challenges/Challenges'))
const LoveNotes = lazy(() => import('@/pages/notes/LoveNotes'))
const Memories = lazy(() => import('@/pages/memories/Memories'))
const CalendarPage = lazy(() => import('@/pages/calendar/CalendarPage'))
const Profile = lazy(() => import('@/pages/profile/Profile'))
const PartnerProfile = lazy(() => import('@/pages/profile/PartnerProfile'))
const ProfileEdit = lazy(() => import('@/pages/profile/ProfileEdit'))
const Settings = lazy(() => import('@/pages/profile/Settings'))

const AdminLayout = lazy(() => import('@/pages/admin/AdminLayout'))
const AdminDashboard = lazy(() => import('@/pages/admin/AdminDashboard'))
const AdminGames = lazy(() => import('@/pages/admin/AdminGames'))
const AdminQuestions = lazy(() => import('@/pages/admin/AdminQuestions'))
const AdminContent = lazy(() => import('@/pages/admin/AdminContent'))

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Landing />} />
          <Route path="about" element={<About />} />
          <Route path="how-it-works" element={<HowItWorks />} />
          <Route path="privacy" element={<Privacy />} />
          <Route path="terms" element={<Terms />} />
        </Route>

        <Route element={<AuthLayout />}>
          <Route element={<GuestOnly />}>
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
          </Route>
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password" element={<ResetPassword />} />
        </Route>

        <Route element={<RequireAuth />}>
          {/* Full-screen experiences without the app chrome */}
          <Route path="room/:code" element={<GameRoom />} />
          <Route path="join/:code" element={<JoinCouple />} />

          <Route element={<AppLayout />}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="pair" element={<Pair />} />
            <Route path="games" element={<GamesLibrary />} />
            <Route path="games/:slug" element={<GameDetails />} />
            <Route path="results/:roomId" element={<GameResults />} />
            <Route path="daily" element={<DailyQuestions />} />
            <Route path="challenges" element={<Challenges />} />
            <Route path="notes" element={<LoveNotes />} />
            <Route path="memories" element={<Memories />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="favorites" element={<Favorites />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="profile" element={<Profile />} />
            <Route path="profile/partner" element={<PartnerProfile />} />
            <Route path="profile/edit" element={<ProfileEdit />} />
            <Route path="settings" element={<Settings />} />

            <Route element={<RequireAdmin />}>
              <Route path="admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="games" element={<AdminGames />} />
                <Route path="questions" element={<AdminQuestions />} />
                <Route path="content" element={<AdminContent />} />
              </Route>
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
