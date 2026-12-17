export type Role = 'customer' | 'manager' | 'admin';

export interface GeoLocation {
  lat: number;
  lng: number;
  label?: string;
  city?: string;
  precision?: 'street' | 'city' | string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string;
  city?: string;
  address?: string;
  location?: GeoLocation;
  status: 'active' | 'blocked';
  createdAt: string;
  lastLoginAt?: string | null;
  permissions: string[];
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

export interface PickupQuote extends PickupPoint {
  distanceKm: number;
  travelMinutes: number;
  travelMode: 'walk' | 'car';
  travelLabel: string;
  readyMinutes: number;
  etaLabel: string;
  etaFrom: string;
  etaTo: string;
  isNearest: boolean;
  available: boolean;
}

export interface StockByWarehouse {
  warehouseId: string;
  warehouseName: string;
  city: string;
  qty: number;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  count: number;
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
  stockByWarehouse?: StockByWarehouse[];
}

export interface DeliveryStockItem {
  productId: string;
  title: string;
  image: string;
  price: number;
  requested: number;
  available: number;
  enough: boolean;
  byWarehouse: { warehouseId: string; warehouseName: string; city: string; qty: number }[];
}

export interface DeliveryPointTiming {
  distanceKm: number;
  travelMinutes: number;
  travelMode: 'walk' | 'car';
  travelLabel: string;
  readyMinutes: number;
  etaLabel: string;
  etaFrom: string;
  etaTo: string;
}

export interface DeliveryQuote {
  destination: GeoLocation & { city: string; address: string };
  mode: 'courier' | 'pickup';
  available: boolean;
  shortages: {
    productId: string;
    title: string;
    requested: number;
    available: number;
    missing?: number;
    reason: string;
  }[];
  stock: {
    items: DeliveryStockItem[];
    totalUnits: number;
  };
  allocations: {
    warehouseId: string;
    warehouseName: string;
    city: string;
    units: number;
    items: { productId: string; title: string; image: string; price: number; qty: number }[];
  }[];
  fulfillment: { warehouseCount: number; units: number };
  nearestPointId: string | null;
  selectedPointId: string | null;
  pickupPoints: PickupQuote[];
  selectedPoint: (PickupQuote & DeliveryPointTiming) | null;
  pickup:
    | (PickupQuote &
        DeliveryPointTiming & {
          etaMinutes: number;
          sourceWarehouses: { warehouseId: string; name: string; city: string }[];
        })
    | null;
  courier: {
    distanceKm: number;
    etaMinutes: number;
    etaFrom: string;
    etaTo: string;
    etaLabel: string;
    price: number;
    intercity: boolean;
    sourceWarehouses: { warehouseId: string; name: string; city: string }[];
  };
  deliveryPrice: number;
  calculatedAt: string;
}

export interface DeliveryPointsResponse {
  cities: { id: string; name: string; region: string; center: { lat: number; lng: number } }[];
  warehouses: Warehouse[];
  pickupPoints: PickupPoint[];
  generatedAt: string;
}

export interface ProductsResponse {
  items: Product[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  sort: string;
  facets: {
    categories: { id: string; name: string; count: number }[];
    brands: string[];
  };
}

export interface CartLine {
  productId: string;
  title: string;
  brand: string;
  image: string;
  price: number;
  qty: number;
  stock: number;
}

export interface OrderLine {
  productId: string;
  title: string;
  brand: string;
  image: string;
  price: number;
  qty: number;
}

export type OrderStatus = 'new' | 'processing' | 'shipped' | 'done' | 'cancelled';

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
  items: OrderLine[];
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
    destination: GeoLocation & { city: string; address: string };
    distanceKm: number;
    etaMinutes: number;
    etaFrom: string | null;
    etaTo: string | null;
    etaLabel: string;
    pointId: string | null;
    pointName: string | null;
    warehouseCount: number;
    calculatedAt: string;
  } | null;
  allocations?: {
    warehouseId: string;
    warehouseName: string;
    city: string;
    units: number;
    items: { productId: string; title: string; image: string; price: number; qty: number }[];
  }[];
  history: { status: OrderStatus; ts: string; by: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface Session {
  token: string;
  user: User;
}

export interface PublicUser extends User {
  ordersCount?: number;
  totalSpent?: number;
}

export interface AuditEntry {
  id: string;
  ts: string;
  level: 'info' | 'warn' | 'security' | 'error';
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
