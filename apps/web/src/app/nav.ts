import {
  Home, Swords, Trophy, BarChart3, User, Users, Megaphone, History, Settings,
  LayoutDashboard, ClipboardList, Grid3x3, KeyRound, ListChecks, Calculator,
  ScrollText, ShieldAlert, Award, CalendarClock, type LucideIcon,
} from 'lucide-react';

export interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean }
export interface NavGroup { title: string; items: NavItem[] }

/** Bottom bar on mobile, in the order requested by the product owner. */
export const PLAYER_BOTTOM_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/scrims', label: 'Scrims', icon: Swords },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/rankings', label: 'Rankings', icon: BarChart3 },
  { to: '/tournaments', label: 'Tournaments', icon: Trophy },
];

/** Desktop sidebar: the five primary entries plus secondary sections. */
export const PLAYER_SIDEBAR: NavGroup[] = [
  { title: 'Play', items: [
    PLAYER_BOTTOM_NAV[0]!, PLAYER_BOTTOM_NAV[4]!, PLAYER_BOTTOM_NAV[1]!, PLAYER_BOTTOM_NAV[3]!,
  ] },
  { title: 'You', items: [
    PLAYER_BOTTOM_NAV[2]!,
    { to: '/teams', label: 'My team', icon: Users },
    { to: '/certificates', label: 'Certificates', icon: Award },
  ] },
  { title: 'More', items: [
    { to: '/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/history', label: 'History', icon: History },
    { to: '/settings', label: 'Settings', icon: Settings },
  ] },
];

export const ADMIN_SIDEBAR: NavGroup[] = [
  { title: 'Overview', items: [{ to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true }] },
  { title: 'Events', items: [
    { to: '/admin/tournaments', label: 'Tournaments', icon: Trophy },
    { to: '/admin/scrims', label: 'Scrims', icon: Swords },
    { to: '/admin/matches', label: 'Matches', icon: CalendarClock },
  ] },
  { title: 'Participants', items: [
    { to: '/admin/registrations', label: 'Registrations', icon: ClipboardList },
    { to: '/admin/slots', label: 'Slots', icon: Grid3x3 },
    { to: '/admin/teams', label: 'Teams', icon: Users },
    { to: '/admin/users', label: 'Users', icon: User },
  ] },
  { title: 'Match operations', items: [
    { to: '/admin/rooms', label: 'Rooms', icon: KeyRound },
    { to: '/admin/results', label: 'Results', icon: ListChecks },
    { to: '/admin/scoring', label: 'Scoring', icon: Calculator },
  ] },
  { title: 'Rankings', items: [{ to: '/admin/leaderboards', label: 'Leaderboards', icon: BarChart3 }] },
  { title: 'Communication', items: [{ to: '/admin/announcements', label: 'Announcements', icon: Megaphone }] },
  { title: 'System', items: [
    { to: '/admin/logs', label: 'Activity logs', icon: ScrollText },
    { to: '/admin/disputes', label: 'Disputes', icon: ShieldAlert },
    { to: '/admin/certificates', label: 'Certificates', icon: Award },
  ] },
];
