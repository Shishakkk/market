import type {
  Category,
  DeliveryPointsResponse,
  DeliveryQuote,
  Order,
  Product,
  ProductsResponse,
  Session,
  User
} from '../types';

const TOKEN_KEY = 'kt_token';

export class ApiError extends Error {
  status: number;
  code: string;
  fields?: Record<string, string>;

  constructor(
    message: string,
    status = 500,
    code = 'error',
    fields?: Record<string, string>
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string | null; keepalive?: boolean } = {}
): Promise<T> {
  const token = options.token === undefined ? getToken() : options.token;
  const response = await fetch(`/api${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    keepalive: options.keepalive
  });

  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      payload?.error?.message ?? 'Не удалось выполнить запрос',
      response.status,
      payload?.error?.code ?? 'error',
      payload?.error?.fields
    );
  }
  return payload as T;
}

export const api = {
  async login(email: string, password: string) {
    return request<Session>('/auth/login', {
      method: 'POST',
      body: { email, password },
      token: null
    });
  },

  async register(input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    city?: string;
    address?: string;
  }) {
    return request<Session>('/auth/register', {
      method: 'POST',
      body: input,
      token: null
    });
  },

  async me() {
    return request<{ user: User }>('/auth/me');
  },

  async logout() {
    return request<void>('/auth/logout', { method: 'POST' });
  },

  async updateProfile(input: {
    name?: string;
    phone?: string;
    city?: string;
    address?: string;
  }) {
    return request<{ user: User }>('/auth/profile', {
      method: 'PATCH',
      body: input
    });
  },

  async categories() {
    return request<{ items: Category[] }>('/categories');
  },

  async products(params: Record<string, string | number | undefined>) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') query.set(key, String(value));
    }
    return request<ProductsResponse>(`/products?${query.toString()}`);
  },

  async product(id: string) {
    return request<{ product: Product; related: Product[] }>(`/products/${id}`);
  },

  async deliveryPoints() {
    return request<DeliveryPointsResponse>('/delivery/points');
  },

  async deliveryEstimate(input: {
    city: string;
    address: string;
    items: { productId: string; qty: number }[];
    delivery: 'courier' | 'pickup';
    pointId?: string | null;
  }) {
    const query = new URLSearchParams({
      city: input.city,
      address: input.address,
      items: input.items.map((item) => `${item.productId}:${item.qty}`).join(','),
      delivery: input.delivery
    });
    if (input.pointId) query.set('pointId', input.pointId);
    return request<{ quote: DeliveryQuote; calculatedAt: string }>(
      `/delivery/estimate?${query.toString()}`
    );
  },

  async orders() {
    return request<{ items: Order[] }>('/orders');
  },

  async createOrder(input: {
    items: { productId: string; qty: number }[];
    customer: {
      name: string;
      email: string;
      phone: string;
      city: string;
      address: string;
      comment: string;
    };
    delivery: 'courier' | 'pickup';
    payment: 'card' | 'sbp' | 'on_delivery';
    promo: string;
    deliveryPointId?: string | null;
  }) {
    return request<{ order: Order }>('/orders', { method: 'POST', body: input });
  },

  track(action: string, meta: Record<string, unknown> = {}) {
    const token = getToken();
    void fetch('/api/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ action, meta }),
      keepalive: true
    }).catch(() => undefined);
  }
};

export function adminUrl() {
  return import.meta.env.DEV ? 'http://localhost:4200' : '/admin/';
}
