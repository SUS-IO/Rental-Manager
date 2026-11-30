// One line per screen. To add a module later: create its file, add a route here.
import { LEVEL } from './core/roles.js';

export const ROUTES = [
  { path: '/dashboard', title: 'Dashboard', nav: { section: '', label: 'Dashboard', icon: 'chart' },
    load: () => import('./modules/dashboard/dashboard.js') },

  { path: '/assets/vehicles', title: 'Vehicle timeline', nav: { section: 'Assets', label: 'Vehicles', icon: 'bike' },
    load: () => import('./modules/assets/index.js') },
  { path: '/assets/helmets', title: 'Helmet timeline', nav: { section: 'Assets', label: 'Helmets', icon: 'helmet' },
    load: () => import('./modules/assets/index.js') },

  { path: '/masters/customers', title: 'Customers', nav: { section: 'Masters', label: 'Customers', icon: 'user' },
    load: () => import('./modules/masters/customers.js') },
  { path: '/masters/vehicles', title: 'Vehicle master', nav: { section: 'Masters', label: 'Vehicles', icon: 'bike' },
    load: () => import('./modules/masters/vehicles.js') },
  { path: '/masters/helmets', title: 'Helmet master', nav: { section: 'Masters', label: 'Helmets', icon: 'helmet' },
    load: () => import('./modules/masters/helmets.js') },
  { path: '/masters/locations', title: 'Locations', nav: { section: 'Masters', label: 'Locations', icon: 'pin' },
    load: () => import('./modules/masters/locations.js') },
  { path: '/masters/users', title: 'Users', minRank: LEVEL.ADMIN, nav: { section: 'Masters', label: 'Users', icon: 'users' },
    load: () => import('./modules/masters/users.js') },

  { path: '/settings/charges', title: 'Other charges', minRank: LEVEL.ADMIN, nav: { section: 'Settings', label: 'Other charges', icon: 'tag' },
    load: () => import('./modules/settings/charges.js') },
];

// Bottom bar on phones (keep to 3 plus Menu).
export const BOTTOM = ['/dashboard', '/assets/vehicles', '/assets/helmets'];
