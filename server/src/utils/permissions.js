export const ROLES = ['customer', 'manager', 'admin'];

export const ROLE_LABELS = {
  customer: 'Покупатель',
  manager: 'Менеджер',
  admin: 'Администратор'
};

export const PERMISSIONS = {
  customer: ['profile.read', 'profile.write', 'orders.own', 'orders.create'],
  manager: [
    'profile.read',
    'profile.write',
    'orders.own',
    'orders.create',
    'orders.read.all',
    'orders.update',
    'products.read.admin',
    'delivery.map.read',
    'warehouses.read',
    'users.read',
    'logs.read',
    'stats.read'
  ],
  admin: [
    'profile.read',
    'profile.write',
    'orders.own',
    'orders.create',
    'orders.read.all',
    'orders.update',
    'products.read.admin',
    'products.write',
    'delivery.map.read',
    'warehouses.read',
    'warehouses.write',
    'users.read',
    'users.roles.write',
    'users.status.write',
    'logs.read',
    'stats.read'
  ]
};

export function can(user, permission) {
  if (!user) return false;
  const list = user.permissions ?? PERMISSIONS[user.role] ?? [];
  return list.includes(permission);
}

export function publicUser(user) {
  if (!user) return null;
  const { passwordHash, dbId, tokenVersion, ...safe } = user;
  return {
    ...safe,
    permissions: user.permissions ?? PERMISSIONS[user.role] ?? []
  };
}
