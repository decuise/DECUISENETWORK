import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FoodCategory, MenuItem, Restaurant } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

const CATEGORY_PILLS = [
  { label: 'All', cuisine: '', icon: 'restaurant' },
  { label: 'Pizza', cuisine: 'Pizza', icon: 'local_pizza' },
  { label: 'Ramen', cuisine: 'Ramen', icon: 'ramen_dining' },
  { label: 'Burgers', cuisine: 'Burgers', icon: 'lunch_dining' },
  { label: 'Healthy', cuisine: 'Healthy', icon: 'eco' },
  { label: 'Indian', cuisine: 'Indian', icon: 'rice_bowl' },
  { label: 'Italian', cuisine: 'Italian', icon: 'dinner_dining' },
  { label: 'Bowls', cuisine: 'Bowls', icon: 'bowl_food' },
];

export const HomeDiscoveryPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState(params.get('q') || '');
  const [cuisine, setCuisine] = useState('');
  const [openOnly, setOpenOnly] = useState(false);

  const load = async (qVal = query, cVal = cuisine, openVal = openOnly) => {
    setLoading(true);
    try {
      const res = await apiClient.get<Restaurant[]>('/api/v1/restaurants', {
        q: qVal,
        cuisine: cVal,
        open_only: openVal ? 'true' : undefined,
      });
      setRestaurants(res.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const qParam = params.get('q') || '';
    setQuery(qParam);
    void load(qParam, cuisine, openOnly);
  }, [params, cuisine, openOnly]);

  return (
    <div>
      {/* Hero Section (Stitch exact: surface-subtle + brand-yellow promo pill) */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-3 sm:pt-gutter-lg md:pt-gutter-xl">
        <div className="bg-surface-subtle border border-brand-light rounded-xl p-4 sm:p-gutter-lg md:p-gutter-xl flex flex-col gap-2.5 sm:gap-gutter-md max-w-4xl">
          <div className="inline-flex items-center gap-1.5 sm:gap-gutter-sm self-start px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-brand-yellow text-brand-dark">
            <span className="material-symbols-outlined text-[14px] sm:text-[16px]" aria-hidden="true">bolt</span>
            <span className="font-label text-label-sm">Fast delivery from local kitchens</span>
          </div>

          <h1 className="font-display text-[22px] leading-[28px] tracking-[-0.3px] sm:text-display-lg-mobile md:text-display-lg text-brand-dark text-balance">
            Fresh meals from local kitchens, delivered fast.
          </h1>

          <p className="font-body text-[13px] leading-[18px] sm:text-body-lg text-muted-text text-pretty max-w-prose">
            Discover neighborhood restaurants, browse live menus, and track your order from kitchen to door.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void load();
            }}
            role="search"
            className="flex flex-row items-center gap-2 sm:gap-gutter-sm pt-0.5 sm:pt-gutter-xs"
          >
            <div className="flex items-center gap-2 sm:gap-gutter-sm flex-1 min-w-0 bg-surface border border-brand-light rounded-full px-3 py-2 sm:px-4 sm:py-3 focus-within:border-brand-dark transition-colors duration-state-change">
              <span className="material-symbols-outlined text-[18px] sm:text-[20px] text-brand-orange shrink-0" aria-hidden="true">search</span>
              <input
                id="home-search-input"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search restaurants or cuisines..."
                className="w-full min-w-0 bg-transparent border-0 p-0 text-body-sm sm:text-body-md text-brand-dark placeholder:text-muted-text focus:ring-0"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-gutter-sm px-4 py-2 sm:px-7 sm:py-3.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md sm:text-label-lg hover:bg-orange-hover transition-colors duration-state-change shrink-0"
            >
              <span className="sm:hidden">Find</span>
              <span className="hidden sm:inline">Find food</span>
            </button>
          </form>
        </div>
      </section>

      {/* Popular Food Categories */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-5 sm:pt-section">
        <div className="flex items-center justify-between gap-gutter-md mb-3 sm:mb-gutter-md">
          <h2 className="font-headline text-headline-sm sm:text-headline-md text-brand-dark">Popular food categories</h2>
          <label className="inline-flex items-center gap-1.5 sm:gap-2 font-label text-label-sm sm:text-label-md text-brand-dark cursor-pointer shrink-0 whitespace-nowrap">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => setOpenOnly(e.target.checked)}
              className="rounded border-brand-light text-brand-orange focus:ring-brand-orange"
            />
            Open now only
          </label>
        </div>

        <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-2 pb-1 sm:pb-0 sm:overflow-visible sm:grid sm:grid-cols-8 sm:gap-gutter-sm md:gap-gutter-md">
          {CATEGORY_PILLS.map((cat) => {
            const active = cuisine === cat.cuisine;
            return (
              <button
                key={cat.label}
                type="button"
                onClick={() => setCuisine(cat.cuisine)}
                className={`shrink-0 w-[72px] sm:w-auto snap-start flex flex-col items-center gap-1.5 sm:gap-gutter-sm p-2.5 sm:p-3 rounded-lg border transition-colors duration-state-change ${
                  active
                    ? 'bg-orange-tint border-brand-orange text-on-orange-tint'
                    : 'bg-surface border-brand-light text-brand-dark hover:border-brand-dark'
                }`}
              >
                <span className="material-symbols-outlined text-[22px] sm:text-[24px]" aria-hidden="true">{cat.icon}</span>
                <span className="font-label text-label-sm sm:text-label-md whitespace-nowrap">{cat.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Featured Restaurants Grid */}
      <section id="featured" className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-6 sm:pt-section">
        <div className="flex items-center justify-between gap-gutter-md mb-gutter-md">
          <h2 className="font-headline text-headline-md text-brand-dark">
            {cuisine ? `${cuisine} restaurants` : 'Featured restaurants'}
          </h2>
          <span className="font-label text-label-md text-muted-text tabular-nums">
            {restaurants.length === 1 ? '1 place' : `${restaurants.length} places`}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-muted-text font-body text-body-md">Finding restaurants near you...</div>
        ) : restaurants.length === 0 ? (
          <div className="p-12 text-center bg-surface-subtle border border-brand-light rounded-xl">
            <p className="font-headline text-headline-sm text-brand-dark">No restaurants matched your filter</p>
            <p className="font-body text-body-md text-muted-text mt-1">Try clearing your search or selecting another category.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            {restaurants.map((r) => (
              <article
                key={r.id}
                onClick={() => navigate(`/restaurants/${r.id}`)}
                className="cursor-pointer group bg-surface border border-brand-light rounded-xl p-gutter-md hover:border-brand-dark transition-colors duration-state-change flex flex-col justify-between gap-gutter-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-headline text-headline-sm text-brand-dark group-hover:text-brand-orange transition-colors">
                        {r.name}
                      </h3>
                      <p className="font-body text-body-sm text-muted-text mt-0.5">{r.cuisine_types.join(' • ')}</p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-sm shrink-0 ${
                        r.is_open ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
                      }`}
                    >
                      {r.is_open ? 'Open' : 'Closed'}
                    </span>
                  </div>
                  <p className="font-body text-body-md text-muted-text mt-3 line-clamp-2">
                    {r.description || 'Freshly prepared meals delivered fast to your doorstep.'}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-brand-light font-label text-label-md tabular-nums">
                  <div className="flex items-center gap-3 text-brand-dark">
                    <span className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px] text-brand-orange">star</span>
                      {r.rating_avg.toFixed(1)} ({r.rating_count})
                    </span>
                    <span className="text-muted-text">• {r.estimated_prep_minutes} min</span>
                  </div>
                  <span className="text-muted-text font-body text-body-sm">Min {formatMoney(r.min_order_minor)}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const RestaurantMenuPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem, items: cartItems } = useCart();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [variantId, setVariantId] = useState('');
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [instructions, setInstructions] = useState('');
  const [favMsg, setFavMsg] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      apiClient.get<{ restaurant: Restaurant }>(`/api/v1/restaurants/${id}`),
      apiClient.get<{ categories: FoodCategory[]; items: MenuItem[] }>(`/api/v1/restaurants/${id}/menu`),
    ])
      .then(([rRes, mRes]) => {
        setRestaurant(rRes.data?.restaurant ?? null);
        setCategories(mRes.data?.categories ?? []);
        setMenuItems(mRes.data?.items ?? []);
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="p-12 text-center text-muted-text">Loading restaurant menu...</div>;
  if (!restaurant) return <div className="p-12 text-center text-muted-text">Restaurant not found.</div>;

  const openCustomize = (item: MenuItem) => {
    setSelectedItem(item);
    const def = item.variants.find((v) => v.is_default) || item.variants[0];
    setVariantId(def ? def.id : '');
    setAddonIds([]);
    setInstructions('');
  };

  const confirmAdd = () => {
    if (!selectedItem) return;
    const v = selectedItem.variants.find((x) => x.id === variantId);
    const addonsTotal = selectedItem.addons
      .filter((a) => addonIds.includes(a.id))
      .reduce((sum, a) => sum + a.price_minor, 0);
    const unitPrice = selectedItem.price_minor + (v?.price_delta_minor ?? 0) + addonsTotal;

    addItem(restaurant.id, restaurant.name, {
      menu_item_id: selectedItem.id,
      variant_id: variantId || null,
      addon_ids: addonIds,
      quantity: 1,
      instructions: instructions.trim() || null,
      name: v ? `${selectedItem.name} (${v.name})` : selectedItem.name,
      unit_price_minor: unitPrice,
    });
    setSelectedItem(null);
  };

  const toggleFav = async () => {
    if (!user) return navigate('/login');
    const res = await apiClient.post<{ favourited: boolean }>('/api/v1/customers/favourites/toggle', {
      target_type: 'RESTAURANT',
      target_id: restaurant.id,
    });
    setFavMsg(res.data?.favourited ? 'Saved' : 'Removed');
  };

  return (
    <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
      <Link to="/discover" className="inline-flex items-center gap-1 font-label text-label-md text-muted-text hover:text-brand-dark mb-4">
        <span className="material-symbols-outlined text-[18px]">arrow_back</span>
        Back to restaurants
      </Link>

      {/* Restaurant Header Card */}
      <div className="bg-surface-subtle border border-brand-light rounded-xl p-gutter-lg flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-headline-lg text-brand-dark">{restaurant.name}</h1>
            <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${restaurant.is_open ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
              {restaurant.is_open ? 'Open' : 'Closed'}
            </span>
          </div>
          <p className="font-body text-body-md text-muted-text mt-1">
            {restaurant.cuisine_types.join(' • ')} • {restaurant.address_line1}, {restaurant.city}
          </p>
          <p className="font-body text-body-md text-brand-dark mt-2">{restaurant.description}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void toggleFav()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface border border-brand-light font-label text-label-md text-brand-dark hover:border-brand-dark"
          >
            <span className="material-symbols-outlined text-[18px] text-brand-orange">favorite</span>
            <span>{favMsg || 'Save'}</span>
          </button>
          {cartItems.length > 0 && (
            <button
              type="button"
              onClick={() => navigate('/cart')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover"
            >
              <span className="material-symbols-outlined text-[18px]">shopping_bag</span>
              <span>View Cart ({cartItems.reduce((s, i) => s + i.quantity, 0)})</span>
            </button>
          )}
        </div>
      </div>

      {/* Menu Categories & Items */}
      <div className="mt-8 flex flex-col gap-8">
        {categories.map((cat) => {
          const catItems = menuItems.filter((m) => m.category_id === cat.id);
          if (catItems.length === 0) return null;
          return (
            <section key={cat.id}>
              <h2 className="font-headline text-headline-md text-brand-dark mb-4">{cat.name}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                {catItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-surface border border-brand-light rounded-xl p-gutter-md flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-headline text-title-md text-brand-dark">{item.name}</h3>
                          <span
                            className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                              item.is_veg ? 'bg-success/10 text-success' : 'bg-surface-subtle text-muted-text'
                            }`}
                          >
                            {item.is_veg ? 'Veg' : 'Non-Veg'}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-muted-text mt-1">{item.description}</p>
                      </div>
                      <span className="font-headline text-title-md text-brand-dark tabular-nums shrink-0">
                        {formatMoney(item.price_minor)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-brand-light">
                      <span className="font-body text-body-sm text-muted-text">
                        {item.prep_time_minutes} min prep{item.calories ? ` • ${item.calories} kcal` : ''}
                      </span>
                      <button
                        type="button"
                        disabled={!item.is_available || !restaurant.is_open}
                        onClick={() => openCustomize(item)}
                        className="px-4 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover disabled:opacity-40 transition-colors"
                      >
                        {item.is_available ? 'Add to Cart' : 'Unavailable'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {/* Item Customization Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 bg-brand-dark/40 flex items-center justify-center p-gutter-md">
          <div className="w-full max-w-md bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <h3 className="font-headline text-headline-sm text-brand-dark">{selectedItem.name}</h3>
              <button type="button" onClick={() => setSelectedItem(null)} className="text-muted-text hover:text-brand-dark">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {selectedItem.variants.length > 0 && (
              <div>
                <div className="font-label text-label-md text-brand-dark mb-2">Choose Size / Variant</div>
                <div className="flex flex-col gap-2">
                  {selectedItem.variants.map((v) => (
                    <label key={v.id} className="flex items-center justify-between p-2.5 rounded-DEFAULT bg-surface-subtle border border-brand-light cursor-pointer">
                      <span className="flex items-center gap-2 font-body text-body-md">
                        <input type="radio" name="variant" checked={variantId === v.id} onChange={() => setVariantId(v.id)} />
                        {v.name}
                      </span>
                      <span className="font-label text-label-md tabular-nums">+{formatMoney(v.price_delta_minor)}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {selectedItem.addons.length > 0 && (
              <div>
                <div className="font-label text-label-md text-brand-dark mb-2">Optional Add-ons</div>
                <div className="flex flex-col gap-2">
                  {selectedItem.addons.map((a) => (
                    <label key={a.id} className="flex items-center justify-between p-2.5 rounded-DEFAULT bg-surface-subtle border border-brand-light cursor-pointer">
                      <span className="flex items-center gap-2 font-body text-body-md">
                        <input
                          type="checkbox"
                          checked={addonIds.includes(a.id)}
                          onChange={(e) =>
                            setAddonIds((prev) => (e.target.checked ? [...prev, a.id] : prev.filter((x) => x !== a.id)))
                          }
                        />
                        {a.name}
                      </span>
                      <span className="font-label text-label-md tabular-nums">+{formatMoney(a.price_minor)}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block font-label text-label-md text-brand-dark mb-1.5">Special instructions</label>
              <input
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Less spicy, no onions..."
                className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md focus:border-brand-dark focus:ring-0"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="px-4 py-2 rounded-full bg-surface border border-brand-light font-label text-label-md text-brand-dark"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmAdd}
                className="px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover"
              >
                Add Item
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
