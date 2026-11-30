export const ROLES = [
  { value: 'telecaller', label: 'Telecaller', rank: 1 },
  { value: 'executive', label: 'Executive', rank: 2 },
  { value: 'manager', label: 'Manager', rank: 3 },
  { value: 'admin', label: 'Admin', rank: 4 },
  { value: 'super_admin', label: 'Super Admin', rank: 5 },
];
export const RANK = Object.fromEntries(ROLES.map((r) => [r.value, r.rank]));
export const roleLabel = (v) => ROLES.find((r) => r.value === v)?.label ?? v;
export const rankOf = (profile) => RANK[profile?.role] ?? 0;
export const can = (profile, minRank) => rankOf(profile) >= minRank;

// Named levels so screens read clearly.
export const LEVEL = { ANY: 1, MANAGER: 3, ADMIN: 4, SUPER: 5 };
