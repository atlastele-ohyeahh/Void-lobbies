import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { PlayerLayout } from '@/components/layout/PlayerLayout';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { RequireAdmin, RequireAuth } from './guards';

const Home = lazy(() => import('@/pages/player/Home'));
const EventList = lazy(() => import('@/pages/player/EventList'));
const Rankings = lazy(() => import('@/pages/player/Rankings'));
const Settings = lazy(() => import('@/pages/player/Settings'));
const Auth = lazy(() => import('@/pages/player/Auth'));
const Gallery = lazy(() => import('@/features/dev/Gallery'));
const AdminOverview = lazy(() => import('@/pages/admin/AdminOverview'));
const EventShell = lazy(() => import('@/pages/player/EventDetail').then((m) => ({ default: m.EventShell })));
const MatchRoom = lazy(() => import('@/pages/player/EventDetail').then((m) => ({ default: m.MatchRoom })));
const AdminMatches = lazy(() => import('@/pages/admin/AdminMatches'));
const AdminRooms = lazy(() => import('@/pages/admin/AdminRooms'));
const Results = lazy(() => import('@/pages/player/EventDetail').then((m) => ({ default: m.Results })));
const AdminResults = lazy(() => import('@/pages/admin/AdminResults'));
const AdminScoring = lazy(() => import('@/pages/admin/AdminScoring'));
const Standings = lazy(() => import('@/pages/player/EventDetail').then((m) => ({ default: m.Standings })));
const AdminLeaderboards = lazy(() => import('@/pages/admin/AdminLeaderboards'));
const Slots = lazy(() => import('@/pages/player/EventDetail').then((m) => ({ default: m.Slots })));
const AdminRegistrations = lazy(() => import('@/pages/admin/AdminRegistrations'));
const AdminSlots = lazy(() => import('@/pages/admin/AdminSlots'));
const AdminLogs = lazy(() => import('@/pages/admin/AdminLogs'));
const Overview = lazy(() => import('@/pages/player/EventDetail').then((m) => ({ default: m.Overview })));
const Participants = lazy(() => import('@/pages/player/EventDetail').then((m) => ({ default: m.Participants })));
const AdminEvents = lazy(() => import('@/pages/admin/AdminEvents'));
const AdminEventForm = lazy(() => import('@/pages/admin/AdminEventForm'));
const Profile = lazy(() => import('@/pages/player/Profile'));
const Teams = lazy(() => import('@/pages/player/Teams'));
const Announcements = lazy(() => import('@/pages/player/Simple').then((m) => ({ default: m.Announcements })));
const Notifications = lazy(() => import('@/pages/player/Simple').then((m) => ({ default: m.Notifications })));
const MyCertificates = lazy(() => import('@/pages/player/Simple').then((m) => ({ default: m.MyCertificates })));
const CertificateView = lazy(() => import('@/pages/player/CertificateView'));
const AdminUsers = lazy(() => import('@/pages/admin/AdminPeople').then((m) => ({ default: m.AdminUsers })));
const AdminTeams = lazy(() => import('@/pages/admin/AdminPeople').then((m) => ({ default: m.AdminTeams })));
const AdminAnnouncements = lazy(() => import('@/pages/admin/AdminAnnouncements'));
const AdminDisputes = lazy(() => import('@/pages/admin/AdminDisputes'));
const AdminCertificates = lazy(() => import('@/pages/admin/AdminCertificates'));
const HistoryPage = lazy(() => import('@/pages/player/Simple').then((m) => ({ default: m.HistoryPage })));

const w = (el: JSX.Element) => <Suspense fallback={<CardSkeleton />}>{el}</Suspense>;

const eventRoutes = (kind: 'tournament' | 'scrim') => ({
  path: `${kind === 'tournament' ? 'tournaments' : 'scrims'}/:id`,
  element: w(<EventShell kind={kind} />),
  children: [
    { index: true, element: w(<Overview />) },
    // Participants, slots, room, standings and results need a signed-in user.
    { element: <RequireAuth />, children: [{ path: 'participants', element: w(<Participants />) }, { path: 'slots', element: w(<Slots />) }, { path: 'room', element: w(<MatchRoom />) }, { path: 'results', element: w(<Results />) }, { path: 'standings', element: w(<Standings />) }] },
  ],
});


export const router = createBrowserRouter([
  {
    element: <PlayerLayout />,
    children: [
      { index: true, element: w(<Home />) },
      { path: 'tournaments', element: w(<EventList kind="tournament" />) },
      eventRoutes('tournament'),
      { path: 'scrims', element: w(<EventList kind="scrim" />) },
      eventRoutes('scrim'),
      { path: 'rankings', element: w(<Rankings />) },
      { element: <RequireAuth />, children: [
        { path: 'profile', element: w(<Profile />) },
        { path: 'teams', element: w(<Teams />) },
        { path: 'notifications', element: w(<Notifications />) },
        { path: 'certificates', element: w(<MyCertificates />) },
        { path: 'certificates/:id', element: w(<CertificateView />) },
      ] },
      { path: 'announcements', element: w(<Announcements />) },
      { path: 'history', element: w(<HistoryPage />) },
      { path: 'settings', element: w(<Settings />) },
      { path: 'dev/components', element: w(<Gallery />) },
    ],
  },
  {
    element: <AuthLayout />,
    children: [
      { path: 'login', element: w(<Auth mode="login" />) },
      { path: 'register', element: w(<Auth mode="register" />) },
      { path: 'forgot-password', element: w(<Auth mode="forgot" />) },
    ],
  },
  {
    path: 'admin',
    element: <RequireAdmin />,
    children: [{
      element: <AdminLayout />,
      children: [
        { index: true, element: w(<AdminOverview />) },
        { path: 'tournaments', element: w(<AdminEvents kind="tournament" />) },
        { path: 'tournaments/new', element: w(<AdminEventForm kind="tournament" />) },
        { path: 'tournaments/:id', element: w(<AdminEventForm kind="tournament" />) },
        { path: 'matches', element: w(<AdminMatches />) },
        { path: 'announcements', element: w(<AdminAnnouncements />) },
        { path: 'disputes', element: w(<AdminDisputes />) },
        { path: 'certificates', element: w(<AdminCertificates />) },
        { path: 'leaderboards', element: w(<AdminLeaderboards />) },
        { path: 'results', element: w(<AdminResults />) },
        { path: 'scoring', element: w(<AdminScoring />) },
        { path: 'rooms', element: w(<AdminRooms />) },
        { path: 'registrations', element: w(<AdminRegistrations />) },
        { path: 'slots', element: w(<AdminSlots />) },
        { path: 'logs', element: w(<AdminLogs />) },
        { path: 'scrims', element: w(<AdminEvents kind="scrim" />) },
        { path: 'scrims/new', element: w(<AdminEventForm kind="scrim" />) },
        { path: 'scrims/:id', element: w(<AdminEventForm kind="scrim" />) },
        { path: 'users', element: w(<AdminUsers />) },
        { path: 'teams', element: w(<AdminTeams />) },
      ],
    }],
  },
  { path: '*', element: <Navigate to="/" replace /> },
], { basename: import.meta.env.BASE_URL });
