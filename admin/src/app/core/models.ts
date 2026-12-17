export type Role = 'customer' | 'manager' | 'admin';
export type OrderStatus = 'new' | 'processing' | 'shipped' | 'done' | 'cancelled';
export type LogLevel = 'info' | 'warn' | 'security' | 'error';

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string;
  city?: string;
  status: string;
  createdAt: string;
  lastLoginAt?: string | null;
  permissions: string[];
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  count?: number;
}

export interface Product {
  id: string;
  title: string;
  brand: string;
  category: string;
  price: number;
  oldPrice: number | null;
  rating: number;
  reviews: number;
  stock: number;
  badge: string | null;
  isNew: boolean;
  isHit: boolean;
  color: string;
  colors: string[];
  short: string;
  description: string;
  specs: { label: string; value: string }[];
  image: string;
  active?: boolean;
  createdAt?: string;
}

export interface AdminProduct extends Product {
  active: boolean;
}

export interface OrderItem {
  productId: string;
  title: string;
  brand: string;
  image: string;
  price: number;
  qty: number;
}

export interface Order {
  id: string;
  number: string;
  userId: string;
  customer: {
    name: string;
    email: string;
    phone: string;
    city: string;
    address: string;
    comment: string;
  };
  items: OrderItem[];
  subtotal: number;
  discount: number;
  deliveryPrice: number;
  total: number;
  promo: string | null;
  delivery: 'courier' | 'pickup';
  payment: 'card' | 'sbp' | 'on_delivery';
  status: OrderStatus;
  deliveryPoint?: PickupPoint | null;
  deliveryEstimate?: {
    mode: 'courier' | 'pickup';
    distanceKm: number;
    etaMinutes: number;
    etaLabel: string;
    pointId?: string | null;
    pointName?: string | null;
    warehouseCount?: number;
  } | null;
  allocations?: {
    warehouseId: string;
    warehouseName: string;
    city: string;
    units: number;
    items: { productId: string; title: string; qty: number }[];
  }[];
  history: { status: OrderStatus; ts: string; by: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminUser extends StaffUser {
  ordersCount: number;
  totalSpent: number;
}

export interface Warehouse {
  id: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  handlingMinutes: number;
  cutoff: string;
  phone: string;
}

export interface WarehouseSummary extends Warehouse {
  totalUnits: number;
  skuCount: number;
}

export interface PickupPoint {
  id: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  hours: string;
  phone: string;
  warehouseId: string;
  features: string[];
}

export interface WarehouseProductRow {
  id: string;
  title: string;
  brand: string;
  category: string;
  image: string;
  price: number;
  stock: number;
  active: boolean;
  stocks: Record<string, number>;
}

export interface WarehousesResponse {
  warehouses: WarehouseSummary[];
  products: WarehouseProductRow[];
  updatedAt: string;
}

export interface DeliveryMapUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  city: string;
  address: string;
  location: { lat: number; lng: number; label?: string };
  nearestPoint: PickupPoint | null;
  distanceKm: number;
  travelMode: string;
  travelLabel: string;
  readyMinutes: number;
  etaLabel: string;
}

export interface DeliveryMapResponse {
  cities: { id: string; name: string; region: string; center: { lat: number; lng: number } }[];
  warehouses: Warehouse[];
  pickupPoints: PickupPoint[];
  users: DeliveryMapUser[];
  stats: {
    users: number;
    pickupPoints: number;
    warehouses: number;
    cities: number;
    averageDistanceKm: number;
  };
  generatedAt: string;
}

export interface AuditEntry {
  id: string;
  ts: string;
  level: LogLevel;
  action: string;
  source: 'server' | 'client';
  actor: { id: string; name: string; email: string; role: Role } | null;
  method: string | null;
  path: string | null;
  status: number | null;
  durationMs: number | null;
  ip: string | null;
  userAgent: string | null;
  meta: Record<string, unknown>;
}

export interface LogsResponse {
  items: AuditEntry[];
  total: number;
  limit: number;
  offset: number;
}

export interface AdminStats {
  revenue: number;
  orders: number;
  validOrders: number;
  averageOrder: number;
  customers: number;
  products: number;
  lowStock: { id: string; title: string; image: string; stock: number }[];
  salesByDay: { date: string; label: string; orders: number; revenue: number }[];
  byStatus: Record<OrderStatus, number>;
  topProducts: { productId: string; title: string; qty: number; revenue: number }[];
  recentOrders: Order[];
  generatedAt: string;
}

export interface StatsResponse {
  stats: AdminStats;
  logs: {
    total: number;
    last24h: number;
    warnings24h: number;
    security24h: number;
  };
}

export interface Session {
  token: string;
  user: StaffUser;
}
