import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FoodCategory, MenuItem, Restaurant } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useCart } from '../context/CartContext';

const RECENT_SEARCHES_KEY = 'decuise_recent_searches';

const SEARCH_ALIASES: Record<string, string[]> = {
  biryani: ['briyani', 'briyaini', 'biriyani', 'birani', 'briyany', 'biriyany', 'biryni', 'bryani', 'biriyan'],
  chicken: ['chiken', 'chkn', 'chikan', 'chickn', 'chikken'],
  mutton: ['muton', 'muttn', 'mutten'],
  paneer: ['paner', 'panir', 'panner', 'pneer'],
  noodles: ['noodels', 'nodles', 'noodls', 'noodle'],
  dosa: ['dossa', 'dhosa', 'dosai'],
  idli: ['idly', 'iddli'],
  pizza: ['piza', 'pizz'],
  burger: ['burgur', 'brgr', 'barger'],
  manchurian: ['manchuria', 'manchuriya', 'manchurien'],
  shawarma: ['shwarma', 'shawrma', 'shavarma'],
  parotta: ['parota', 'porotta', 'paratha', 'parata'],
  kebab: ['kabab', 'kebob', 'kabaab'],
  fried: ['fryed', 'frid'],
  rice: ['rise', 'ryce'],
};

const ALIAS_TO_CANONICAL = new Map<string, string>();
for (const [canonical, variants] of Object.entries(SEARCH_ALIASES)) {
  ALIAS_TO_CANONICAL.set(canonical, canonical);
  for (const v of variants) {
    ALIAS_TO_CANONICAL.set(v, canonical);
  }
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalizeToken(token: string): string {
  const direct = ALIAS_TO_CANONICAL.get(token);
  if (direct) return direct;
  return token;
}

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function tokenMatchesHay(rawToken: string, hayNorm: string, hayTokens: string[]): boolean {
  if (!rawToken) return true;
  const token = canonicalizeToken(rawToken);
  if (hayNorm.includes(rawToken) || hayNorm.includes(token)) return true;

  const aliases = SEARCH_ALIASES[token];
  if (aliases && aliases.some((a) => hayNorm.includes(a))) return true;

  if (token.length < 4) return false;
  const maxDist = token.length >= 6 ? 2 : 1;
  for (const ht of hayTokens) {
    if (ht.length < 3) continue;
    const hCanon = canonicalizeToken(ht);
    if (hCanon === token) return true;
    if (hCanon.startsWith(token) || token.startsWith(hCanon)) return true;
    if (editDistance(token, hCanon) <= maxDist) return true;
    if (editDistance(rawToken, ht) <= maxDist) return true;
  }
  return false;
}

function matchesSearchQuery(haystack: string, rawQuery: string): boolean {
  const qNorm = normalizeText(rawQuery);
  if (!qNorm) return true;
  const hayNorm = normalizeText(haystack);
  if (hayNorm.includes(qNorm)) return true;

  const qTokens = qNorm.split(' ').filter(Boolean);
  const hayTokens = hayNorm.split(' ').filter(Boolean);
  return qTokens.every((qt) => tokenMatchesHay(qt, hayNorm, hayTokens));
}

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

interface RestaurantSearchGroup {
  restaurant: Restaurant;
  items: FoodResultItem[];
  matchedByRestaurantOnly: boolean;
}

export const SearchPage: React.FC = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const { restaurantId: cartRestId, restaurantName: cartRestName, items: cartItems, addItem, updateQty } = useCart();

  const [query, setQuery] = useState(params.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState(params.get('category') || '');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'non-veg'>('all');
  const [sortBy, setSortBy] = useState<'relevance' | 'rating' | 'price-low'>('relevance');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [foodItems, setFoodItems] = useState<FoodResultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingSwitch, setPendingSwitch] = useState<{ restaurant: Restaurant; item: FoodResultItem } | null>(null);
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
    if (dietFilter === 'veg') {
      list = list.filter((it) => it.is_veg);
    } else if (dietFilter === 'non-veg') {
      list = list.filter((it) => !it.is_veg);
    }
    if (activeCategoryObj) {
      list = list.filter((it) => {
        const hay = `${it.name} ${it.description || ''} ${it.category_name || ''} ${it.restaurant_name}`;
        return activeCategoryObj.match.some((t) => matchesSearchQuery(hay, t));
      });
    }
    if (qLower) {
      list = list.filter((it) => {
        const hay = `${it.name} ${it.description || ''} ${it.category_name || ''} ${it.restaurant_name}`;
        return matchesSearchQuery(hay, qLower);
      });
    }
    if (sortBy === 'price-low') {
      list.sort((a, b) => a.price_minor - b.price_minor);
    }
    return list;
  }, [foodItems, dietFilter, activeCategoryObj, qLower, sortBy]);

  const hasFilter = Boolean(qLower || selectedCategory || dietFilter !== 'all');

  const groupedResults = useMemo<RestaurantSearchGroup[]>(() => {
    const itemsByRest = new Map<string, FoodResultItem[]>();
    for (const item of filteredFoods) {
      const bucket = itemsByRest.get(item.restaurant_id);
      if (bucket) {
        bucket.push(item);
      } else {
        itemsByRest.set(item.restaurant_id, [item]);
      }
    }

    const groups: RestaurantSearchGroup[] = [];
    for (const r of restaurants) {
      const matchedItems = itemsByRest.get(r.id) ?? [];
      if (matchedItems.length > 0) {
        groups.push({ restaurant: r, items: matchedItems, matchedByRestaurantOnly: false });
        continue;
      }

      if (!hasFilter || dietFilter !== 'all') continue;

      const rHay = `${r.name} ${r.description || ''} ${r.cuisine_types.join(' ')}`;
      const catHit = activeCategoryObj ? activeCategoryObj.match.some((t) => matchesSearchQuery(rHay, t)) : true;
      const queryHit = qLower ? matchesSearchQuery(rHay, qLower) : true;
      if (catHit && queryHit) {
        groups.push({ restaurant: r, items: [], matchedByRestaurantOnly: true });
      }
    }

    groups.sort((a, b) => {
      if (a.restaurant.is_open !== b.restaurant.is_open) return a.restaurant.is_open ? -1 : 1;
      if (sortBy === 'rating' && a.restaurant.rating_avg !== b.restaurant.rating_avg) {
        return b.restaurant.rating_avg - a.restaurant.rating_avg;
      }
      if (sortBy === 'price-low' && a.items.length > 0 && b.items.length > 0) {
        return a.items[0].price_minor - b.items[0].price_minor;
      }
      if (a.items.length !== b.items.length) return b.items.length - a.items.length;
      return b.restaurant.rating_avg - a.restaurant.rating_avg;
    });

    return groups;
  }, [restaurants, filteredFoods, hasFilter, dietFilter, activeCategoryObj, qLower, sortBy]);

  const getCartEntry = (restId: string, itemId: string) => {
    if (cartRestId !== restId) return { index: -1, qty: 0 };
    const idx = cartItems.findIndex(
      (ci) => ci.menu_item_id === itemId && !ci.variant_id && (!ci.addon_ids || ci.addon_ids.length === 0)
    );
    return { index: idx, qty: idx >= 0 ? cartItems[idx].quantity : 0 };
  };

  const commitAddToCart = (restaurant: Restaurant, item: FoodResultItem) => {
    const existing = getCartEntry(restaurant.id, item.id);
    if (existing.index >= 0) {
      updateQty(existing.index, existing.qty + 1);
      return;
    }
    addItem(restaurant.id, restaurant.name, {
      menu_item_id: item.id,
      name: item.name,
      unit_price_minor: item.price_minor,
      quantity: 1,
      addon_ids: [],
    });
  };

  const handleQuickAdd = (restaurant: Restaurant, item: FoodResultItem) => {
    if (query.trim()) saveRecentSearch(query);
    if (!restaurant.is_open) return;

    const hasOptions = (item.variants && item.variants.length > 0) || (item.addons && item.addons.length > 0);
    if (hasOptions) {
      navigate(`/restaurants/${restaurant.id}`);
      return;
    }

    if (cartRestId && cartRestId !== restaurant.id && cartItems.length > 0) {
      setPendingSwitch({ restaurant, item });
      return;
    }
    commitAddToCart(restaurant, item);
  };

  const cartCount = cartItems.reduce((sum, ci) => sum + ci.quantity, 0);
  const cartTotal = cartItems.reduce((sum, ci) => sum + ci.unit_price_minor * ci.quantity, 0);

  return (
    <div className={`min-h-screen bg-surface ${cartCount > 0 ? 'pb-24' : 'pb-8'}`}>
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
        <section className="flex flex-col gap-1">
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
          <div className="flex gap-3 overflow-x-auto px-1.5 pt-2.5 pb-1.5 -mx-1.5 no-scrollbar">
            {SEARCH_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.cuisine;
              return (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => setSelectedCategory(active ? '' : cat.cuisine)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] group focus:outline-none"
                >
                  <div
                    className={`w-16 h-16 rounded-full overflow-hidden border-2 transition-all ${
                      active
                        ? 'border-brand-orange ring-2 ring-brand-orange/25 ring-offset-2 ring-offset-surface'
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
            {[1, 2].map((n) => (
              <div key={n} className="p-4 rounded-2xl bg-surface border border-brand-light flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex flex-col gap-1.5">
                    <div className="h-5 w-44 rounded bg-surface-subtle animate-pulse" />
                    <div className="h-3.5 w-32 rounded bg-surface-subtle animate-pulse" />
                  </div>
                  <div className="h-5 w-5 rounded bg-surface-subtle animate-pulse" />
                </div>
                <div className="flex gap-3 overflow-hidden">
                  {[1, 2].map((k) => (
                    <div key={k} className="w-[272px] h-[116px] shrink-0 rounded-2xl bg-surface-subtle animate-pulse" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Grouped Results by Restaurant */}
        {!loading && (
          <section className="flex flex-col gap-3.5">
            {/* Compact Filter Pills Row */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() =>
                  setSortBy((prev) =>
                    prev === 'relevance' ? 'rating' : prev === 'rating' ? 'price-low' : 'relevance'
                  )
                }
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border font-label text-[12px] shrink-0 transition-colors ${
                  sortBy !== 'relevance'
                    ? 'bg-brand-orange/10 border-brand-orange text-brand-orange font-semibold'
                    : 'bg-surface border-brand-light text-brand-dark'
                }`}
              >
                <span>
                  {sortBy === 'relevance' ? 'Sort by' : sortBy === 'rating' ? 'Top Rated' : 'Price: Low'}
                </span>
                <span className="material-symbols-outlined text-[15px]">expand_more</span>
              </button>

              <button
                type="button"
                onClick={() => setDietFilter((prev) => (prev === 'veg' ? 'all' : 'veg'))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-label text-[12px] shrink-0 transition-colors ${
                  dietFilter === 'veg'
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-700 font-semibold'
                    : 'bg-surface border-brand-light text-brand-dark'
                }`}
              >
                <span className="w-3 h-3 rounded-[3px] border border-emerald-600 flex items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                </span>
                Veg Dishes
              </button>

              <button
                type="button"
                onClick={() => setDietFilter((prev) => (prev === 'non-veg' ? 'all' : 'non-veg'))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-label text-[12px] shrink-0 transition-colors ${
                  dietFilter === 'non-veg'
                    ? 'bg-red-50 border-red-600 text-red-700 font-semibold'
                    : 'bg-surface border-brand-light text-brand-dark'
                }`}
              >
                <span className="w-3 h-3 rounded-[3px] border border-red-600 flex items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                </span>
                Non-Veg
              </button>

              {hasFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSelectedCategory('');
                    setDietFilter('all');
                    setSortBy('relevance');
                    setParams({}, { replace: true });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-brand-orange font-label text-[12px] font-semibold shrink-0 hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-sm text-brand-dark">
                {hasFilter
                  ? `Results for "${query.trim() || selectedCategory || (dietFilter === 'veg' ? 'Veg' : 'Non-Veg')}"`
                  : 'Popular Kitchens & Dishes'}
              </h2>
              {hasFilter && (
                <span className="font-label text-[11px] text-muted-text shrink-0">
                  {groupedResults.length} {groupedResults.length === 1 ? 'restaurant' : 'restaurants'}
                  {filteredFoods.length > 0 ? ` · ${filteredFoods.length} ${filteredFoods.length === 1 ? 'dish' : 'dishes'}` : ''}
                </span>
              )}
            </div>

            {groupedResults.length === 0 ? (
              <div className="p-8 rounded-2xl bg-surface-subtle border border-brand-light text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[36px] text-muted-text">search_off</span>
                <p className="font-headline text-title-sm text-brand-dark">No matching dishes or restaurants</p>
                <p className="font-body text-body-sm text-muted-text">
                  Try searching for another dish like Biryani, Dosa, Noodles, or clear your filter.
                </p>
                {hasFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setSelectedCategory('');
                      setDietFilter('all');
                      setParams({}, { replace: true });
                    }}
                    className="mt-2 px-4 py-2 rounded-full bg-brand-orange text-white font-label text-label-sm font-semibold"
                  >
                    Reset search
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
                {groupedResults.map(({ restaurant: r, items: matchedItems, matchedByRestaurantOnly }) => {
                  const visibleItems = hasFilter ? matchedItems : matchedItems.slice(0, 8);

                  return (
                    <article
                      key={r.id}
                      className="rounded-2xl bg-surface border border-brand-light p-3.5 shadow-[0_1px_6px_rgba(15,23,42,0.05)] flex flex-col gap-2.5"
                    >
                      {/* Compact Restaurant Header (matches reference layout) */}
                      <Link
                        to={`/restaurants/${r.id}`}
                        onClick={() => query.trim() && saveRecentSearch(query)}
                        className="flex items-start justify-between gap-2 group"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h3 className="font-headline text-[17px] font-bold leading-snug text-brand-dark truncate group-hover:text-brand-orange transition-colors">
                              {r.name}
                            </h3>
                            {!r.is_open && (
                              <span className="px-1.5 py-0.5 rounded bg-surface-subtle text-[9px] font-bold text-muted-text uppercase shrink-0">
                                Closed
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5 text-[12px] text-brand-dark/80 font-medium">
                            {r.rating_avg > 0 ? (
                              <span className="inline-flex items-center gap-1 text-brand-dark font-semibold">
                                <span className="w-4 h-4 rounded-full bg-emerald-600 text-white inline-flex items-center justify-center text-[9px] leading-none">
                                  ★
                                </span>
                                {r.rating_avg.toFixed(1)}
                                {r.rating_count > 0 ? ` (${r.rating_count})` : ''}
                              </span>
                            ) : (
                              <span className={`font-semibold ${r.is_open ? 'text-emerald-600' : 'text-muted-text'}`}>
                                {r.is_open ? 'Open now' : 'Currently closed'}
                              </span>
                            )}
                            {r.estimated_prep_minutes > 0 && (
                              <>
                                <span className="text-muted-text">•</span>
                                <span>{r.estimated_prep_minutes} mins</span>
                              </>
                            )}
                            {r.city && (
                              <>
                                <span className="text-muted-text">•</span>
                                <span className="text-muted-text truncate">{r.city}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <span className="material-symbols-outlined text-[20px] text-muted-text group-hover:text-brand-orange group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5">
                          arrow_forward
                        </span>
                      </Link>

                      {/* Horizontal Scrollable Compact Dish Cards */}
                      {visibleItems.length > 0 ? (
                        <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar snap-x snap-mandatory">
                          {visibleItems.map((item) => {
                            const { index: cartIdx, qty } = getCartEntry(r.id, item.id);
                            const hasOptions =
                              (item.variants && item.variants.length > 0) || (item.addons && item.addons.length > 0);

                            return (
                              <div
                                key={item.id}
                                className="w-[272px] sm:w-[292px] shrink-0 snap-start rounded-2xl bg-surface border border-brand-light p-3 flex items-stretch justify-between gap-3 hover:border-brand-orange/40 transition-colors"
                              >
                                {/* Left: Dish Details */}
                                <Link
                                  to={`/restaurants/${r.id}`}
                                  onClick={() => query.trim() && saveRecentSearch(query)}
                                  className="flex-1 min-w-0 flex flex-col justify-between gap-1.5"
                                >
                                  <div className="flex flex-col gap-1">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        title={item.is_veg ? 'Veg' : 'Non-Veg'}
                                        className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 ${
                                          item.is_veg ? 'border-emerald-600' : 'border-red-600'
                                        }`}
                                      >
                                        <span
                                          className={`w-1.5 h-1.5 rounded-full ${
                                            item.is_veg ? 'bg-emerald-600' : 'bg-red-600'
                                          }`}
                                        />
                                      </span>
                                      {item.category_name && (
                                        <span className="font-label text-[10px] font-medium text-muted-text truncate">
                                          {item.category_name}
                                        </span>
                                      )}
                                    </div>
                                    <h4 className="font-headline text-[14px] font-bold leading-snug text-brand-dark line-clamp-2">
                                      {item.name}
                                    </h4>
                                  </div>

                                  <div className="flex items-center gap-1.5 mt-auto">
                                    <span className="font-mono text-[14px] font-bold text-brand-dark tabular-nums">
                                      {formatMoney(item.price_minor)}
                                    </span>
                                  </div>
                                </Link>

                                {/* Right: Compact Square Thumbnail + Overlapping ADD Button */}
                                <div className="w-[88px] shrink-0 flex flex-col items-center">
                                  <Link
                                    to={`/restaurants/${r.id}`}
                                    onClick={() => query.trim() && saveRecentSearch(query)}
                                    className="block w-[88px] h-[82px] rounded-xl overflow-hidden bg-surface-subtle border border-brand-light/70"
                                  >
                                    {item.image_url ? (
                                      <img
                                        src={item.image_url}
                                        alt={item.name}
                                        className={`w-full h-full object-cover ${!r.is_open ? 'grayscale opacity-75' : ''}`}
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center">
                                        <span className="material-symbols-outlined text-[24px] text-muted-text">
                                          fastfood
                                        </span>
                                      </div>
                                    )}
                                  </Link>

                                  <div className="-mt-3.5 relative z-10 flex flex-col items-center">
                                    {!r.is_open ? (
                                      <span className="px-2.5 py-1 rounded-lg bg-surface text-[10px] font-bold text-muted-text border border-brand-light shadow-sm">
                                        Closed
                                      </span>
                                    ) : qty > 0 && cartIdx >= 0 ? (
                                      <div className="inline-flex items-center rounded-lg bg-emerald-600 text-white overflow-hidden shadow-md border border-emerald-700/20">
                                        <button
                                          type="button"
                                          onClick={() => updateQty(cartIdx, qty - 1)}
                                          aria-label={`Decrease quantity of ${item.name}`}
                                          className="w-6 h-7 flex items-center justify-center hover:bg-black/10 active:bg-black/20 font-bold text-sm"
                                        >
                                          −
                                        </button>
                                        <span className="min-w-[18px] text-center font-mono text-[11px] font-bold">
                                          {qty}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => updateQty(cartIdx, qty + 1)}
                                          aria-label={`Increase quantity of ${item.name}`}
                                          className="w-6 h-7 flex items-center justify-center hover:bg-black/10 active:bg-black/20 font-bold text-sm"
                                        >
                                          +
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleQuickAdd(r, item)}
                                        className="px-4 py-1 rounded-lg bg-white border border-brand-light text-emerald-700 hover:bg-emerald-50 font-label text-[11px] font-extrabold tracking-wide shadow-md transition-colors active:scale-95"
                                      >
                                        ADD
                                      </button>
                                    )}
                                    {hasOptions && r.is_open && qty === 0 && (
                                      <span className="text-[9px] text-muted-text mt-0.5 leading-none">
                                        Customisable
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : matchedByRestaurantOnly ? (
                        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-surface-subtle border border-brand-light">
                          <span className="font-body text-[12px] text-muted-text">
                            Matches restaurant name or cuisine. Browse full menu.
                          </span>
                          <Link
                            to={`/restaurants/${r.id}`}
                            onClick={() => query.trim() && saveRecentSearch(query)}
                            className="font-label text-[12px] font-semibold text-brand-orange hover:underline shrink-0"
                          >
                            View menu
                          </Link>
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Replace Cart Confirmation Modal */}
      {pendingSwitch && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="replace-cart-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-surface border border-brand-light p-5 shadow-xl flex flex-col gap-3">
            <h3 id="replace-cart-title" className="font-headline text-title-md text-brand-dark">
              Replace cart items?
            </h3>
            <p className="font-body text-body-sm text-muted-text">
              Your cart has items from <strong className="text-brand-dark">{cartRestName || 'another restaurant'}</strong>.
              Start a new cart with <strong className="text-brand-dark">{pendingSwitch.item.name}</strong> from{' '}
              <strong className="text-brand-dark">{pendingSwitch.restaurant.name}</strong>?
            </p>
            <div className="flex items-center justify-end gap-2 mt-2">
              <button
                type="button"
                onClick={() => setPendingSwitch(null)}
                className="px-4 py-2 rounded-xl border border-brand-light font-label text-label-sm text-brand-dark hover:bg-surface-subtle"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  commitAddToCart(pendingSwitch.restaurant, pendingSwitch.item);
                  setPendingSwitch(null);
                }}
                className="px-4 py-2 rounded-xl bg-brand-orange text-white font-label text-label-sm font-semibold hover:opacity-95"
              >
                Replace &amp; Add
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom Cart Bar */}
      {cartCount > 0 && (
        <div className="fixed bottom-20 md:bottom-4 left-0 right-0 z-40 px-gutter-md pointer-events-none">
          <div className="max-w-4xl mx-auto">
            <div className="pointer-events-auto flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-surface border border-brand-light shadow-lg">
              <Link
                to={cartRestId ? `/restaurants/${cartRestId}` : '/cart'}
                className="min-w-0 flex-1 flex flex-col"
              >
                <span className="font-headline text-[13px] font-bold text-brand-dark truncate">
                  {cartRestName || 'Your Cart'}
                </span>
                <span className="font-body text-[11px] text-muted-text underline">
                  View full menu
                </span>
              </Link>
              <Link
                to="/cart"
                className="shrink-0 flex flex-col items-center justify-center px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white active:scale-[0.98] transition-all"
              >
                <span className="font-headline text-[13px] font-bold leading-tight">View Cart</span>
                <span className="font-mono text-[10px] text-white/90 leading-tight tabular-nums">
                  {cartCount} {cartCount === 1 ? 'item' : 'items'} • {formatMoney(cartTotal)}
                </span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
