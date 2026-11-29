// Minimal Razorpay REST client built on fetch, so payment routes run on
// Cloudflare Workers (the official SDK depends on Node's http stack).
const API_BASE = 'https://api.razorpay.com/v1';

export type RazorpayOrder = {
  id: string;
  amount: number | string;
  currency: string;
  receipt?: string | null;
  notes?: Record<string, string | number> | null;
};

export type RazorpayPayment = {
  id: string;
  order_id: string;
  amount: number | string;
  currency: string;
  status: string;
};

export function createRazorpay(keyId: string, keySecret: string) {
  const authorization = `Basic ${btoa(`${keyId}:${keySecret}`)}`;

  async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
    const response = await fetch(`${API_BASE}${path}`, {
      method: init?.method || 'GET',
      headers: {
        Authorization: authorization,
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
    if (!response.ok) {
      throw new Error(`Razorpay ${init?.method || 'GET'} ${path.split('?')[0]} failed: ${response.status}`);
    }
    return response.json() as Promise<T>;
  }

  return {
    orders: {
      all: (query: { receipt: string; count: number }) =>
        call<{ items: RazorpayOrder[] }>(
          `/orders?${new URLSearchParams({ receipt: query.receipt, count: String(query.count) })}`
        ),
      create: (body: {
        amount: number;
        currency: string;
        receipt: string;
        notes?: Record<string, string>;
      }) => call<RazorpayOrder>('/orders', { method: 'POST', body }),
      fetch: (orderId: string) => call<RazorpayOrder>(`/orders/${encodeURIComponent(orderId)}`),
    },
    payments: {
      fetch: (paymentId: string) =>
        call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`),
      capture: (paymentId: string, amount: number, currency: string) =>
        call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}/capture`, {
          method: 'POST',
          body: { amount, currency },
        }),
    },
  };
}
