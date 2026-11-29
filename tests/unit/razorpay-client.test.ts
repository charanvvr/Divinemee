import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRazorpay } from '@/lib/razorpay';

const fetchMock = vi.fn();

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function respondWith(body: unknown, status = 200) {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

describe('fetch-based Razorpay client', () => {
  const razorpay = createRazorpay('rzp_test_key', 'test_secret');
  const expectedAuth = `Basic ${btoa('rzp_test_key:test_secret')}`;

  it('creates an order with basic auth and a JSON body', async () => {
    respondWith({ id: 'order_1', amount: 39800, currency: 'INR' });
    const order = await razorpay.orders.create({ amount: 39800, currency: 'INR', receipt: 'dm_1' });

    expect(order.id).toBe('order_1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.razorpay.com/v1/orders');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe(expectedAuth);
    expect(JSON.parse(init.body)).toEqual({ amount: 39800, currency: 'INR', receipt: 'dm_1' });
  });

  it('looks up orders by receipt', async () => {
    respondWith({ items: [] });
    await razorpay.orders.all({ receipt: 'dm_abc', count: 1 });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.razorpay.com/v1/orders?receipt=dm_abc&count=1');
  });

  it('captures a payment for the expected amount', async () => {
    respondWith({ id: 'pay_1', status: 'captured' });
    await razorpay.payments.capture('pay_1', 27900, 'INR');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.razorpay.com/v1/payments/pay_1/capture');
    expect(JSON.parse(init.body)).toEqual({ amount: 27900, currency: 'INR' });
  });

  it('escapes ids in the path', async () => {
    respondWith({ id: 'x' });
    await razorpay.payments.fetch('pay_1/../orders');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.razorpay.com/v1/payments/pay_1%2F..%2Forders');
  });

  it('throws on a non-2xx response without leaking the secret', async () => {
    respondWith({ error: { description: 'Authentication failed' } }, 401);
    await expect(razorpay.orders.fetch('order_1')).rejects.toThrow('Razorpay GET /orders/order_1 failed: 401');
    await expect(razorpay.orders.fetch('order_1')).rejects.not.toThrow(/test_secret/);
  });
});
