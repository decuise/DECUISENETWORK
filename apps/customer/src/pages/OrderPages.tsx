import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Order, OrderStatus } from '@decuise/shared-types';
import { RealtimeClient } from '@decuise/api-client';
import { LiveDeliveryMap } from '@decuise/design-system';
import { formatMoney } from '@decuise/validation';
import { apiClient, ENV, getAuthToken } from '../lib/env';
import { useCart } from '../context/CartContext';

const LIFECYCLE: { status: OrderStatus; label: string; icon: string }[] = [
  { status: 'PENDING', label: 'Placed', icon: 'receipt_long' },
  { status: 'CONFIRMED', label: 'Confirmed', icon: 'check_circle' },
  { status: 'PREPARING', label: 'Preparing', icon: 'skillet' },
  { status: 'READY_FOR_PICKUP', label: 'Ready', icon: 'takeout_dining' },
  { status: 'RIDER_ASSIGNED', label: 'Rider Assigned', icon: 'two_wheeler' },
  { status: 'PICKED_UP', label: 'Picked Up', icon: 'inventory_2' },
  { status: 'OUT_FOR_DELIVERY', label: 'On the Way', icon: 'local_shipping' },
  { status: 'DELIVERED', label: 'Delivered', icon: 'home' },
];

export const OrderHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get<Order[]>('/api/v1/orders')
      .then((res) => setOrders(res.data ?? []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-12 text-center text-muted-text">Loading order history...</div>;

  return (
    <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
      <h1 className="font-display text-headline-lg text-brand-dark mb-6">Order History</h1>
      {orders.length === 0 ? (
        <div className="bg-surface-subtle border border-brand-light rounded-xl p-10 text-center">
          <p className="font-headline text-headline-sm text-brand-dark">No orders yet</p>
          <p className="font-body text-body-md text-muted-text mt-1">Your past and active orders will appear here.</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-4 px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md"
          >
            Explore Restaurants
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((o) => (
            <div
              key={o.id}
              className="bg-surface border border-brand-light rounded-xl p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-mono-sm text-brand-dark font-bold">{o.order_number}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-orange-tint text-on-orange-tint font-label text-label-sm">
                    {o.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="font-headline text-title-md text-brand-dark mt-1">
                  {o.restaurant_name || o.restaurant_id}
                </div>
                <div className="font-body text-body-sm text-muted-text">
                  {new Date(o.created_at).toLocaleString()} • {formatMoney(o.total_minor)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/orders/${o.id}/track`)}
                className="px-5 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-label-md text-brand-dark hover:border-brand-dark"
              >
                Track / Details
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const OrderTrackingPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addItem, clearCart } = useCart();
  const [order, setOrder] = useState<Order | null>(null);
  const [liveRiderLoc, setLiveRiderLoc] = useState<{ lat: number; lng: number; recordedAt?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState('');

  const fetchOrder = async () => {
    if (!id) return;
    try {
      const res = await apiClient.get<Order>(`/api/v1/orders/${id}`);
      const next = res.data ?? null;
      setOrder(next);
      if (next?.latest_rider_location) {
        setLiveRiderLoc({
          lat: next.latest_rider_location.latitude,
          lng: next.latest_rider_location.longitude,
          recordedAt: next.latest_rider_location.recorded_at,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchOrder();
    if (!id) return;
    const rt = new RealtimeClient({
      wsBaseUrl: ENV.wsBaseUrl,
      channel: `order:${id}`,
      getToken: getAuthToken,
      onEvent: (evt) => {
        if (evt?.type === 'DELIVERY_LOCATION_UPDATED' && evt.payload) {
          const lat = Number(evt.payload.latitude);
          const lng = Number(evt.payload.longitude);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            setLiveRiderLoc({ lat, lng, recordedAt: evt.timestamp });
            return;
          }
        }
        void fetchOrder();
      },
      onPollFallback: fetchOrder,
      pollIntervalMs: 7000,
    });
    rt.start();
    return () => rt.stop();
  }, [id]);

  if (loading) return <div className="p-12 text-center text-muted-text">Loading live tracking...</div>;
  if (!order) return <div className="p-12 text-center text-muted-text">Order not found.</div>;

  const canCancel = order.status === 'PENDING' || order.status === 'CONFIRMED';
  const activeIndex = LIFECYCLE.findIndex((s) => s.status === order.status);

  const handleCancel = async () => {
    await apiClient.post(`/api/v1/orders/${order.id}/cancel`, { reason: 'Customer requested cancellation' });
    await fetchOrder();
  };

  const handleReorder = () => {
    clearCart();
    for (const item of order.items ?? []) {
      addItem(order.restaurant_id, order.restaurant_name || 'Restaurant', {
        menu_item_id: item.menu_item_id,
        variant_id: null,
        addon_ids: [],
        quantity: item.quantity,
        instructions: item.instructions,
        name: item.item_name,
        unit_price_minor: item.unit_price_minor,
      });
    }
    navigate('/cart');
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/api/v1/reviews', {
      order_id: order.id,
      restaurant_rating: rating,
      rider_rating: rating,
      comment,
    });
    setMsg('Thank you for your review!');
  };

  return (
    <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg flex flex-col gap-6">
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="font-mono text-mono-sm text-muted-text">{order.order_number}</span>
            <h1 className="font-display text-headline-lg text-brand-dark">{order.restaurant_name}</h1>
          </div>
          <div className="flex items-center gap-2">
            {canCancel && (
              <button
                type="button"
                onClick={() => void handleCancel()}
                className="px-4 py-2 rounded-full bg-error text-on-error font-label text-label-md"
              >
                Cancel Order
              </button>
            )}
            <button
              type="button"
              onClick={handleReorder}
              className="px-4 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-label-md text-brand-dark"
            >
              Reorder
            </button>
          </div>
        </div>

        {order.status === 'CANCELLED' ? (
          <div className="p-4 rounded-lg bg-error/10 text-error font-label text-label-lg">
            Order Cancelled {order.cancellation_reason ? `— ${order.cancellation_reason}` : ''}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {LIFECYCLE.map((step, idx) => {
              const done = idx <= activeIndex;
              return (
                <div
                  key={step.status}
                  className={`p-3 rounded-lg border text-center flex flex-col items-center gap-1 ${
                    done
                      ? 'bg-orange-tint border-brand-orange text-on-orange-tint'
                      : 'bg-surface-subtle border-brand-light text-muted-text'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]">{step.icon}</span>
                  <span className="font-label text-label-sm">{step.label}</span>
                </div>
              );
            })}
          </div>
        )}

        {order.rider_name && (
          <div className="p-4 rounded-lg bg-surface-subtle border border-brand-light flex items-center gap-3">
            <span className="material-symbols-outlined text-brand-orange text-[24px]">two_wheeler</span>
            <div>
              <div className="font-label text-label-md text-brand-dark">Rider: {order.rider_name}</div>
              <div className="font-body text-body-sm text-muted-text">{order.rider_phone || 'Assigned to your delivery'}</div>
            </div>
          </div>
        )}

        {order.status !== 'CANCELLED' && (
          <LiveDeliveryMap
            restaurant={{
              lat: order.restaurant_latitude,
              lng: order.restaurant_longitude,
              label: order.restaurant_name || 'Restaurant',
              address: order.restaurant_address,
            }}
            customer={{
              lat: order.delivery_latitude,
              lng: order.delivery_longitude,
              label: 'You',
              address: order.delivery_address_snapshot,
            }}
            rider={
              liveRiderLoc
                ? {
                    lat: liveRiderLoc.lat,
                    lng: liveRiderLoc.lng,
                    label: order.rider_name || 'Rider',
                    recordedAt: liveRiderLoc.recordedAt,
                  }
                : undefined
            }
          />
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
          <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Order Summary</h2>
          {(order.items ?? []).map((it) => (
            <div key={it.id} className="flex justify-between py-2 border-b border-brand-light font-body text-body-md">
              <span>{it.quantity}× {it.item_name}</span>
              <span className="tabular-nums">{formatMoney(it.total_price_minor)}</span>
            </div>
          ))}
          <div className="flex justify-between font-headline text-title-md text-brand-dark pt-3 mt-2">
            <span>Total ({order.payment_status})</span>
            <span className="tabular-nums">{formatMoney(order.total_minor)}</span>
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
          <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Delivery &amp; Timeline</h2>
          <p className="font-body text-body-md text-brand-dark mb-4">
            <strong>Address:</strong> {order.delivery_address_snapshot}
          </p>
          <div className="flex flex-col gap-2">
            {(order.status_history ?? []).map((h) => (
              <div key={h.id} className="font-body text-body-sm text-muted-text">
                <strong className="text-brand-dark">{h.to_status.replace(/_/g, ' ')}</strong> —{' '}
                {new Date(h.created_at).toLocaleTimeString()} ({h.note || h.changed_by_role})
              </div>
            ))}
          </div>
        </div>
      </div>

      {order.status === 'DELIVERED' && (
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
          <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Rate Your Order</h2>
          {msg ? (
            <p className="font-label text-label-md text-success">{msg}</p>
          ) : (
            <form onSubmit={handleReview} className="flex flex-wrap gap-3 items-end">
              <div>
                <label className="block font-label text-label-sm mb-1">Rating (1-5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="w-24 rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md"
                />
              </div>
              <div className="flex-1 min-w-[220px]">
                <label className="block font-label text-label-sm mb-1">Review Comment</label>
                <input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="How was the food and delivery?"
                  className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md"
              >
                Submit Review
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
