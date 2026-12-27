import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FoodCategory, MenuItem, Restaurant } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';

const RECENT_SEARCHES_KEY = 'decuise_recent_searches';

const SEARCH_CATEGORIES: Array<{ label: string; cuisine: string; match: string[]; image: string }> = [
  { label: 'Biryani', cuisine: 'Biryani', match: ['biryani', 'biriyani', 'dum', 'hyderabadi', 'pulao', 'mandi'], image: '/categories/biryani.jpg' },
  { label: 'Fast Food', cuisine: 'Fast Food', match: ['fast food', 'pizza', 'burger', 'ramen'], image: '/categories/fast-food.jpg' },
  { label: 'Tiffins', cuisine: 'South Indian', match: ['south indian', 'tiffin', 'dosa', 'idli', 'vada', 'poori', 'pongal', 'uthappam'], image: '/categories/tiffins.jpg' },
  { label: 'Chinese', cuisine: 'Chinese', match: ['chinese', 'noodle', 'chowmein', 'fried rice', 'manchurian', 'momo', 'chilli'], image: '/categories/chinese.jpg' },
  { label: 'Rolls', cuisine: 'Rolls', match: ['roll', 'wrap', 'shawarma', 'kathi', 'frankie'], image: '/categories/rolls.jpg' },
  { label: 'Thalis', cuisine: 'Thali', match: ['thali', 'meal', 'andhra meal', 'veg meal', 'combo'], image: '/categories/thalis.jpg' },
  { label: 'Kebabs', cuisine: 'Kebabs', match: ['kebab', 'tandoor', 'grill', 'bbq', 'tikka', 'wings'], image: '/categories/kebabs.jpg' },
  { label: 'Snacks', cuisine: 'Street Food', match: ['street food', 'snack', 'chaat', 'samosa', 'pav bhaji', 'vada pav'], image: '/categories/snacks.jpg' },
  { label: 'Desserts', cuisine: 'Desserts', match: ['dessert', 'cake', 'pastry', 'sweet', 'mithai', 'brownie', 'waffle'], image: '/categories/desserts.jpg' },
  { label: 'Ice Cream', cuisine: 'Ice Cream', match: ['ice cream', 'gelato', 'sundae', 'kulfi'], image: '/categories/ice-cream.jpg' },
  { label: 'Beverages', cuisine: 'Beverages', match: ['beverage', 'shake', 'milkshake', 'juice', 'lassi', 'coffee'], image: '/categories/beverages.jpg' },
  { label: 'Bakery', cuisine: 'Bakery', match: ['bakery', 'cafe', 'sandwich', 'croissant', 'cupcake', 'donut'], image: '/categories/bakery.jpg' },
];

interface FoodResultItem extends MenuItem {
  restaurant_name: string;
  restaurant_is_open: boolean;
  category_name?: string;
}

export const SearchPage: React.FC = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState(params.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState(params.get('category') || '');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [foodItems, setFoodItems] = useState<FoodResultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const res = await apiClient.get<Restaurant[]>('/api/v1/restaurants');
        const list = res.data ?? [];
        if (cancelled) return;
        setRestaurants(list);

        if (list.length > 0) {
          const results = await Promise.allSettled(
            list.map(async (r) => {
              const mRes = await apiClient.get<{ categories: FoodCategory[]; items: MenuItem[] }>(
                `/api/v1/restaurants/${r.id}/menu`
              );
              const catMap = new Map<string, string>();
              for (const c of mRes.data?.categories ?? []) {
                catMap.set(c.id, c.name);
              }
              return (mRes.data?.items ?? [])
                .filter((it) => it.is_available !== false)
                .map((it) => ({
                  ...it,
                  restaurant_name: r.name,
                  restaurant_is_open: r.is_open,
                  category_name: it.category_id ? catMap.get(it.category_id) : undefined,
                }));
            })
          );
          if (cancelled) return;
          const allItems: FoodResultItem[] = [];
          for (const r of results) {
            if (r.status === 'fulfilled') allItems.push(...r.value);
          }
          setFoodItems(allItems);
        } else {
          setFoodItems([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = query.trim();
    if (clean) saveRecentSearch(clean);
    setParams(clean ? { q: clean } : {}, { replace: true });
    inputRef.current?.blur();
  };

  const activeCategoryObj = SEARCH_CATEGORIES.find((c) => c.cuisine === selectedCategory);
  const qLower = query.trim().toLowerCase();

  const filteredFoods = useMemo(() => {
    let list = [...foodItems];
    if (activeCategoryObj) {
      list = list.filter((it) => {
        const hay = `${it.name} ${it.description || ''} ${it.category_name || ''} ${it.restaurant_name}`.toLowerCase();
        return activeCategoryObj.match.some((t) => hay.includes(t));
      });
    }
    if (qLower) {
      list = list.filter((it) => {
        const hay = `${it.name} ${it.description || ''} ${it.category_name || ''} ${it.restaurant_name}`.toLowerCase();
        return hay.includes(qLower);
      });
    }
    return list;
  }, [foodItems, activeCategoryObj, qLower]);

  const filteredRestaurants = useMemo(() => {
    let list = [...restaurants];
    if (activeCategoryObj) {
      const matchingRestIds = new Set(filteredFoods.map((f) => f.restaurant_id));
      list = list.filter((r) => {
        if (matchingRestIds.has(r.id)) return true;
        const hay = `${r.name} ${r.description || ''} ${r.cuisine_types.join(' ')}`.toLowerCase();
        return activeCategoryObj.match.some((t) => hay.includes(t));
      });
    }
    if (qLower) {
      const matchingRestIds = new Set(filteredFoods.map((f) => f.restaurant_id));
      list = list.filter((r) => {
        if (matchingRestIds.has(r.id)) return true;
        const hay = `${r.name} ${r.description || ''} ${r.cuisine_types.join(' ')}`.toLowerCase();
        return hay.includes(qLower);
      });
    }
    return list;
  }, [restaurants, activeCategoryObj, qLower, filteredFoods]);

  const hasFilter = Boolean(qLower || selectedCategory);

  return (
    <div className="min-h-screen bg-surface">
      {/* Sticky Search Header */}
      <div className="sticky top-0 z-30 bg-surface border-b border-brand-light pt-[env(safe-area-inset-top)]">
        <div className="max-w-4xl mx-auto px-gutter-md py-3">
          <form onSubmit={handleSubmit} role="search" className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              className="w-10 h-10 rounded-full bg-surface-subtle border border-brand-light inline-flex items-center justify-center text-brand-dark shrink-0 active:scale-95 transition-transform"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>

            <div className="flex-1 flex items-center gap-2 bg-surface-subtle border border-brand-light rounded-full px-3.5 py-2.5 focus-within:border-brand-orange transition-colors">
              <span className="material-symbols-outlined text-[20px] text-brand-orange shrink-0" aria-hidden="true">
                search
              </span>
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search restaurants, biryani, dishes..."
                aria-label="Search restaurants or food items"
                className="w-full bg-transparent border-0 p-0 text-body-md text-brand-dark placeholder:text-muted-text focus:ring-0 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="text-muted-text hover:text-brand-dark inline-flex items-center justify-center shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-gutter-md py-5 flex flex-col gap-6">
        {/* Recent Searches */}
        {!hasFilter && recentSearches.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-sm text-brand-dark">Recent Searches</h2>
              <button
                type="button"
                onClick={clearRecentSearches}
                className="font-label text-label-sm text-brand-orange hover:underline"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {recentSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setQuery(term);
                    saveRecentSearch(term);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm text-brand-dark hover:border-brand-orange transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px] text-muted-text">history</span>
                  {term}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Categories */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-title-md text-brand-dark">Categories</h2>
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className="font-label text-label-sm text-brand-orange hover:underline"
              >
                Clear filter
              </button>
            )}
          </div>
          <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
            {SEARCH_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.cuisine;
              return (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => setSelectedCategory(active ? '' : cat.cuisine)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] group"
                >
                  <div
                    className={`w-16 h-16 rounded-full overflow-hidden border-2 transition-all ${
                      active
                        ? 'border-brand-orange ring-2 ring-brand-orange/25 scale-105'
                        : 'border-brand-light group-hover:border-brand-orange/50'
                    }`}
                  >
                    <img src={cat.image} alt={cat.label} className="w-full h-full object-cover" />
                  </div>
                  <span
                    className={`font-label text-[11px] leading-tight text-center ${
                      active ? 'text-brand-orange font-semibold' : 'text-brand-dark'
                    }`}
                  >
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 rounded-2xl bg-surface-subtle animate-pulse" />
            ))}
          </div>
        )}

        {/* Food Items */}
        {!loading && (
          <section className="flex flex-col gap-3">
            <h2 className="font-headline text-title-md text-brand-dark">
              {hasFilter ? `Food Items (${filteredFoods.length})` : 'Recent Food Items'}
            </h2>
            {filteredFoods.length === 0 ? (
              <div className="p-6 rounded-2xl bg-surface-subtle border border-brand-light text-center font-body text-body-sm text-muted-text">
                No matching dishes found.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredFoods.slice(0, hasFilter ? 24 : 8).map((item) => (
                  <Link
                    key={item.id}
                    to={`/restaurants/${item.restaurant_id}`}
                    onClick={() => query.trim() && saveRecentSearch(query)}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-surface border border-brand-light hover:border-brand-orange/50 transition-colors"
                  >
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-surface-subtle shrink-0 flex items-center justify-center">
                      {item.image_url ? (
                        <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="material-symbols-outlined text-[24px] text-muted-text">fastfood</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-headline text-title-sm text-brand-dark truncate">{item.name}</span>
                        {!item.restaurant_is_open && (
                          <span className="px-1.5 py-0.5 rounded bg-surface-subtle text-[9px] font-bold text-muted-text uppercase shrink-0">
                            Offline
                          </span>
                        )}
                      </div>
                      <p className="font-body text-[12px] text-muted-text truncate">{item.restaurant_name}</p>
                      <span className="font-mono text-[13px] font-bold text-brand-dark tabular-nums">
                        {formatMoney(item.price_minor)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Restaurants */}
        {!loading && (
          <section className="flex flex-col gap-3">
            <h2 className="font-headline text-title-md text-brand-dark">
              Restaurants ({filteredRestaurants.length})
            </h2>
            {filteredRestaurants.length === 0 ? (
              <div className="p-6 rounded-2xl bg-surface-subtle border border-brand-light text-center font-body text-body-sm text-muted-text">
                No matching restaurants found.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {filteredRestaurants.map((r) => (
                  <Link
                    key={r.id}
                    to={`/restaurants/${r.id}`}
                    onClick={() => query.trim() && saveRecentSearch(query)}
                    className="flex items-center gap-3.5 p-3 rounded-2xl bg-surface border border-brand-light hover:border-brand-orange/50 transition-colors"
                  >
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-surface-subtle shrink-0 flex items-center justify-center">
                      {r.cover_url || r.logo_url ? (
                        <img
                          src={r.cover_url || r.logo_url || ''}
                          alt={r.name}
                          className={`w-full h-full object-cover ${!r.is_open ? 'grayscale opacity-70' : ''}`}
                        />
                      ) : (
                        <span className="material-symbols-outlined text-[24px] text-muted-text">storefront</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-headline text-title-sm text-brand-dark truncate">{r.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-[10px] font-bold shrink-0 ${
                            r.is_open
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-surface-subtle text-muted-text border border-brand-light'
                          }`}
                        >
                          {r.is_open ? 'ONLINE' : 'OFFLINE'}
                        </span>
                      </div>
                      <p className="font-body text-[12px] text-muted-text truncate mt-0.5">
                        {r.cuisine_types.join(' • ') || 'Fresh Local Kitchen'}
                      </p>
                      <div className="flex items-center gap-2 text-[12px] text-muted-text mt-0.5">
                        <span className="text-emerald-700 font-semibold">★ {r.rating_avg.toFixed(1)}</span>
                        <span>·</span>
                        <span>{r.estimated_prep_minutes} min</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
