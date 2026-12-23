import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FoodCategory, MenuItem, Restaurant } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

const CATEGORY_PILLS: Array<{ label: string; cuisine: string; match?: string[]; icon: string; image?: string }> = [
  { label: 'All', cuisine: '', icon: 'restaurant', image: '/categories/all-foods.jpg' },
  { label: 'Biryani', cuisine: 'Indian', icon: 'rice_bowl', image: '/categories/biryani.jpg' },
  { label: 'Fast Food', cuisine: 'Fast Food', match: ['fast food', 'pizza', 'burger', 'ramen'], icon: 'fastfood', image: '/categories/fast-food.jpg' },
  { label: 'Healthy', cuisine: 'Healthy', icon: 'eco', image: '/categories/healthy.jpg' },
  { label: 'Multi Cuisine', cuisine: 'Multi Cuisine', match: ['multi', 'continental', 'italian', 'chinese', 'indian', 'north indian', 'south indian'], icon: 'dinner_dining', image: '/categories/multi-cuisine.jpg' },
  { label: 'Bowls', cuisine: 'Bowls', icon: 'bowl_food', image: '/categories/bowls.jpg' },
];

type SortKey = 'default' | 'rating' | 'eta';

export const HomeDiscoveryPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState(params.get('q') || '');
  const [cuisine, setCuisine] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [rating4Plus, setRating4Plus] = useState(false);
  const [fastOnly, setFastOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('default');

  const activePill = CATEGORY_PILLS.find((p) => p.cuisine === cuisine);

  const load = async (qVal = query, cVal = cuisine, openVal = openOnly) => {
    setLoading(true);
    try {
      const pill = CATEGORY_PILLS.find((p) => p.cuisine === cVal);
      const res = await apiClient.get<Restaurant[]>('/api/v1/restaurants', {
        q: qVal,
        cuisine: pill?.match ? undefined : cVal,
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

  const filteredRestaurants = useMemo(() => {
    let list = [...restaurants];
    if (activePill?.match) {
      const terms = activePill.match;
      list = list.filter((r) => {
        const hay = `${r.cuisine_types.join(' ')} ${r.name} ${r.description || ''}`.toLowerCase();
        return terms.some((t) => hay.includes(t));
      });
    }
    if (rating4Plus) list = list.filter((r) => r.rating_avg >= 4.0);
    if (fastOnly) list = list.filter((r) => r.estimated_prep_minutes <= 30);
    if (sortBy === 'rating') list.sort((a, b) => b.rating_avg - a.rating_avg);
    else if (sortBy === 'eta') list.sort((a, b) => a.estimated_prep_minutes - b.estimated_prep_minutes);
    return list;
  }, [restaurants, rating4Plus, fastOnly, sortBy]);

  const hasActiveFilters = Boolean(cuisine || openOnly || fastOnly || rating4Plus || sortBy !== 'default');

  const resetAllFilters = () => {
    setCuisine('');
    setOpenOnly(false);
    setFastOnly(false);
    setRating4Plus(false);
    setSortBy('default');
  };

  return (
    <div>
<<<<<<< HEAD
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
=======
      {/* "What's on your mind?" Category Strip (Top-of-Feed, Side-Scrollable on Mobile) */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
        <div className="flex items-center justify-between gap-gutter-md mb-3">
          <h2 className="font-headline text-headline-sm md:text-headline-md text-brand-dark">What&apos;s on your mind?</h2>
          {cuisine && (
            <button
              type="button"
              onClick={() => setCuisine('')}
              className="font-label text-label-sm text-brand-purple hover:underline"
            >
              Clear category
            </button>
          )}
        </div>

        <div className="flex items-start gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-cols-6 lg:gap-gutter-md lg:overflow-visible lg:pb-0">
>>>>>>> 03b650909c9b0e8f32b0c80456a56e014204c1d5
          {CATEGORY_PILLS.map((cat) => {
            const active = cuisine === cat.cuisine;
            return (
              <button
                key={cat.label}
                type="button"
                onClick={() => setCuisine(cat.cuisine)}
<<<<<<< HEAD
                className={`shrink-0 w-[72px] sm:w-auto snap-start flex flex-col items-center gap-1.5 sm:gap-gutter-sm p-2.5 sm:p-3 rounded-lg border transition-colors duration-state-change ${
                  active
                    ? 'bg-orange-tint border-brand-orange text-on-orange-tint'
                    : 'bg-surface border-brand-light text-brand-dark hover:border-brand-dark'
                }`}
              >
                <span className="material-symbols-outlined text-[22px] sm:text-[24px]" aria-hidden="true">{cat.icon}</span>
                <span className="font-label text-label-sm sm:text-label-md whitespace-nowrap">{cat.label}</span>
=======
                className="group shrink-0 w-[82px] sm:w-[92px] lg:w-auto flex flex-col items-center justify-start gap-1.5 bg-transparent py-1 transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none"
              >
                {cat.image ? (
                  <>
                    <span
                      className={`w-20 h-20 md:w-24 md:h-24 rounded-full flex items-center justify-center transition-all duration-150 ${
                        active
                          ? 'bg-brand-yellow/45 ring-2 ring-brand-orange/35'
                          : 'bg-transparent group-hover:bg-surface-subtle/60'
                      }`}
                    >
                      <img
                        src={cat.image}
                        alt={cat.label}
                        className={`w-[74px] h-[74px] md:w-[88px] md:h-[88px] object-contain mix-blend-multiply transition-transform duration-150 ${
                          active ? 'scale-105' : 'group-hover:scale-105'
                        }`}
                      />
                    </span>
                    <span
                      className={`font-label text-label-sm md:text-label-md text-center transition-colors ${
                        active
                          ? 'text-brand-orange font-semibold border-b-2 border-brand-orange pb-0.5'
                          : 'text-brand-dark group-hover:text-brand-orange'
                      }`}
                    >
                      {cat.label}
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      className={`w-14 h-14 md:w-16 md:h-16 rounded-full flex items-center justify-center transition-colors ${
                        active ? 'bg-brand-dark text-brand-yellow' : 'bg-surface-subtle text-brand-orange'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[24px] md:text-[26px]" aria-hidden="true">{cat.icon}</span>
                    </span>
                    <span
                      className={`font-label text-label-sm md:text-label-md truncate w-full text-center transition-colors ${
                        active
                          ? 'text-brand-orange font-semibold border-b-2 border-brand-orange pb-0.5'
                          : 'text-brand-dark group-hover:text-brand-orange'
                      }`}
                    >
                      {cat.label}
                    </span>
                  </>
                )}
>>>>>>> 03b650909c9b0e8f32b0c80456a56e014204c1d5
              </button>
            );
          })}
        </div>
      </section>

<<<<<<< HEAD
      {/* Featured Restaurants Grid */}
      <section id="featured" className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-6 sm:pt-section">
        <div className="flex items-center justify-between gap-gutter-md mb-gutter-md">
=======
      {/* Compact Discovery Promo Strip */}
      <section className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-md">
        <div className="bg-brand-dark text-brand-light rounded-2xl px-gutter-lg py-5 md:px-8 md:py-6 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-col gap-1 max-w-xl">
            <h1 className="font-display text-headline-md md:text-headline-lg text-brand-light text-balance">
              Craving something fresh? Order in minutes.
            </h1>
          </div>
          <button
            type="button"
            onClick={() => document.getElementById('featured')?.scrollIntoView({ behavior: 'smooth' })}
            className="self-start md:self-center inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover transition-colors shrink-0"
          >
            <span>Explore Kitchens</span>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_downward</span>
          </button>
        </div>
      </section>

      {/* Sticky Single-Row Filter & Sort Bar */}
      <div className="sticky top-[104px] md:top-16 z-30 bg-surface/95 backdrop-blur border-y border-brand-light mt-gutter-lg">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {activePill && activePill.cuisine && (
            <button
              type="button"
              onClick={() => setCuisine('')}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm whitespace-nowrap shadow-sm hover:bg-orange-hover transition-colors"
            >
              <span>{activePill.label}</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">close</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpenOnly((v) => !v)}
            className={`px-3.5 py-1.5 rounded-full border font-label text-label-sm whitespace-nowrap transition-colors ${
              openOnly
                ? 'bg-brand-dark text-brand-light border-brand-dark'
                : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
            }`}
          >
            Open Now
          </button>
          <button
            type="button"
            onClick={() => setFastOnly((v) => !v)}
            className={`px-3.5 py-1.5 rounded-full border font-label text-label-sm whitespace-nowrap transition-colors ${
              fastOnly
                ? 'bg-brand-dark text-brand-light border-brand-dark'
                : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
            }`}
          >
            Fast Delivery (&le;30 min)
          </button>
          <button
            type="button"
            onClick={() => setRating4Plus((v) => !v)}
            className={`px-3.5 py-1.5 rounded-full border font-label text-label-sm whitespace-nowrap transition-colors ${
              rating4Plus
                ? 'bg-brand-dark text-brand-light border-brand-dark'
                : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
            }`}
          >
            Ratings 4.0+
          </button>
          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'rating' ? 'default' : 'rating'))}
            className={`px-3.5 py-1.5 rounded-full border font-label text-label-sm whitespace-nowrap transition-colors ${
              sortBy === 'rating'
                ? 'bg-brand-purple text-brand-white border-brand-purple'
                : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
            }`}
          >
            Sort: Top Rated
          </button>
          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'eta' ? 'default' : 'eta'))}
            className={`px-3.5 py-1.5 rounded-full border font-label text-label-sm whitespace-nowrap transition-colors ${
              sortBy === 'eta'
                ? 'bg-brand-purple text-brand-white border-brand-purple'
                : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
            }`}
          >
            Sort: Fastest
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="ml-auto px-3.5 py-1.5 rounded-full border border-brand-light bg-surface-subtle text-brand-dark font-label text-label-sm whitespace-nowrap hover:border-brand-dark transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Restaurants Grid */}
      <section id="featured" className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
        <div className="flex items-center justify-between gap-gutter-md mb-4">
>>>>>>> 03b650909c9b0e8f32b0c80456a56e014204c1d5
          <h2 className="font-headline text-headline-md text-brand-dark">
            {cuisine ? `${cuisine} restaurants` : 'Restaurants to explore'}
          </h2>
          <span className="font-label text-label-md text-muted-text tabular-nums">
            {filteredRestaurants.length === 1 ? '1 place' : `${filteredRestaurants.length} places`}
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="rounded-2xl border border-brand-light bg-surface overflow-hidden animate-pulse">
                <div className="aspect-[16/10] bg-surface-subtle" />
                <div className="p-4 space-y-2.5">
                  <div className="h-5 w-2/3 rounded bg-surface-subtle" />
                  <div className="h-4 w-1/2 rounded bg-surface-subtle" />
                  <div className="h-4 w-3/4 rounded bg-surface-subtle" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredRestaurants.length === 0 ? (
          <div className="p-12 text-center bg-surface-subtle border border-brand-light rounded-2xl">
            <span className="material-symbols-outlined text-[40px] text-muted-text mb-2" aria-hidden="true">storefront</span>
            <p className="font-headline text-headline-sm text-brand-dark">No restaurants matched your filter</p>
            <p className="font-body text-body-md text-muted-text mt-1">Try clearing your search or filters to see all kitchens.</p>
            <button
              type="button"
              onClick={() => {
                setCuisine('');
                setOpenOnly(false);
                setRating4Plus(false);
                setFastOnly(false);
                setSortBy('default');
              }}
              className="mt-4 px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
            {filteredRestaurants.map((r) => {
              const cover = r.cover_url || r.logo_url;
              return (
                <article
                  key={r.id}
                  onClick={() => navigate(`/restaurants/${r.id}`)}
                  className="cursor-pointer group bg-surface border border-brand-light rounded-2xl overflow-hidden hover:shadow-md hover:border-brand-dark transition-all duration-150 flex flex-col"
                >
                  {/* 16:10 Cover Image + Bottom Scrim & Offer/Status Badge */}
                  <div className="relative aspect-[16/10] bg-surface-subtle overflow-hidden">
                    {cover ? (
                      <img
                        src={cover}
                        alt={r.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-brand-dark flex items-center justify-center">
                        <span className="material-symbols-outlined text-[48px] text-brand-yellow/80" aria-hidden="true">restaurant</span>
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent" />
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-brand-yellow text-brand-dark font-label text-label-sm">
                        {r.min_order_minor > 0 ? `Min ${formatMoney(r.min_order_minor)}` : 'No Min Order'}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                          r.is_open ? 'bg-brand-purple text-brand-white' : 'bg-brand-dark text-brand-light'
                        }`}
                      >
                        {r.is_open ? 'OPEN' : 'CLOSED'}
                      </span>
                    </div>
                  </div>

                  {/* Strictly 3 Compact Metadata Lines */}
                  <div className="p-4 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-headline text-title-md text-brand-dark group-hover:text-brand-orange transition-colors truncate">
                        {r.name}
                      </h3>
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-success/15 text-success font-label text-label-sm shrink-0 tabular-nums">
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">star</span>
                        {r.rating_avg.toFixed(1)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 font-label text-label-sm text-brand-dark tabular-nums">
                      <span>{r.estimated_prep_minutes}–{r.estimated_prep_minutes + 10} mins</span>
                      <span className="text-muted-text">•</span>
                      <span className="text-muted-text truncate">{r.city || 'Local Delivery'}</span>
                    </div>

                    <p className="font-body text-body-sm text-muted-text truncate">
                      {r.cuisine_types.join(', ') || r.description || 'Freshly prepared meals'}
                    </p>
                  </div>
                </article>
              );
            })}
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
  const { addItem, updateQty, items: cartItems } = useCart();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [variantId, setVariantId] = useState('');
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [instructions, setInstructions] = useState('');
  const [favMsg, setFavMsg] = useState('');
  const [dishQuery, setDishQuery] = useState('');
  const [dietFilter, setDietFilter] = useState<'ALL' | 'VEG' | 'NON_VEG'>('ALL');
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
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
    if (item.variants.length === 0 && item.addons.length === 0) {
      addItem(restaurant.id, restaurant.name, {
        menu_item_id: item.id,
        variant_id: null,
        addon_ids: [],
        quantity: 1,
        instructions: null,
        name: item.name,
        unit_price_minor: item.price_minor,
      });
      return;
    }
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

  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);
  const cartSubtotal = cartItems.reduce((s, i) => s + i.unit_price_minor * i.quantity, 0);

  const getItemQtyInCart = (menuItemId: string) =>
    cartItems.filter((c) => c.menu_item_id === menuItemId).reduce((s, c) => s + c.quantity, 0);

  const stepSimpleItem = (menuItemId: string, delta: number) => {
    const idx = cartItems.findIndex((c) => c.menu_item_id === menuItemId);
    if (idx >= 0) updateQty(idx, cartItems[idx].quantity + delta);
  };

  const matchesFilter = (item: MenuItem) => {
    if (dietFilter === 'VEG' && !item.is_veg) return false;
    if (dietFilter === 'NON_VEG' && item.is_veg) return false;
    if (dishQuery.trim()) {
      const q = dishQuery.trim().toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
      );
    }
    return true;
  };

  return (
    <div className="max-w-4xl mx-auto px-gutter-md pt-gutter-md pb-24">
      <Link to="/" className="inline-flex items-center gap-1 font-label text-label-md text-muted-text hover:text-brand-dark mb-3">
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
        Back to restaurants
      </Link>

      {/* Swiggy-Style Restaurant Summary Card */}
      <div className="bg-surface border border-brand-light rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-headline-lg-mobile md:text-headline-lg text-brand-dark">{restaurant.name}</h1>
              <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${restaurant.is_open ? 'bg-brand-purple text-brand-white' : 'bg-brand-dark text-brand-light'}`}>
                {restaurant.is_open ? 'OPEN' : 'CLOSED'}
              </span>
            </div>
            <p className="font-body text-body-sm text-muted-text mt-1">
              {restaurant.cuisine_types.join(', ')} • {restaurant.address_line1}, {restaurant.city}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-success/15 text-success font-label text-label-sm tabular-nums">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">star</span>
              {restaurant.rating_avg.toFixed(1)} ({restaurant.rating_count})
            </span>
            <button
              type="button"
              onClick={() => void toggleFav()}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm text-brand-dark hover:border-brand-dark"
            >
              <span className="material-symbols-outlined text-[16px] text-brand-orange" aria-hidden="true">favorite</span>
              <span>{favMsg || 'Save'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-brand-light font-label text-label-sm text-brand-dark">
          <span className="inline-flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px] text-brand-orange" aria-hidden="true">schedule</span>
            {restaurant.estimated_prep_minutes}–{restaurant.estimated_prep_minutes + 10} mins
          </span>
          <span className="text-muted-text">•</span>
          <span>Min order {formatMoney(restaurant.min_order_minor)}</span>
        </div>
      </div>

      {/* In-Menu Dish Search & Veg/Non-Veg Filter Bar */}
      <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="flex items-center gap-2 flex-1 bg-surface-subtle border border-brand-light rounded-full px-4 py-2 focus-within:border-brand-dark">
          <span className="material-symbols-outlined text-[18px] text-muted-text" aria-hidden="true">search</span>
          <input
            type="search"
            value={dishQuery}
            onChange={(e) => setDishQuery(e.target.value)}
            placeholder="Search for dishes..."
            className="w-full bg-transparent border-0 p-0 text-body-sm text-brand-dark placeholder:text-muted-text focus:ring-0"
          />
        </div>
        <div className="flex items-center gap-2">
          {(['ALL', 'VEG', 'NON_VEG'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setDietFilter(f)}
              className={`px-3.5 py-2 rounded-full border font-label text-label-sm transition-colors ${
                dietFilter === f
                  ? 'bg-brand-dark text-brand-light border-brand-dark'
                  : 'bg-surface text-brand-dark border-brand-light hover:border-brand-dark'
              }`}
            >
              {f === 'ALL' ? 'All' : f === 'VEG' ? 'Veg Only' : 'Non-Veg'}
            </button>
          ))}
        </div>
      </div>

      {/* Menu Categories & Swiggy-Style Item Cards */}
      <div className="mt-6 flex flex-col gap-6">
        {categories.map((cat) => {
          const catItems = menuItems.filter((m) => m.category_id === cat.id && matchesFilter(m));
          if (catItems.length === 0) return null;
          const isCollapsed = Boolean(collapsedCats[cat.id]);
          return (
            <section key={cat.id} className="border-b border-brand-light pb-6">
              <button
                type="button"
                onClick={() => setCollapsedCats((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))}
                className="w-full flex items-center justify-between py-2 text-left"
              >
                <h2 className="font-headline text-headline-sm md:text-headline-md text-brand-dark">
                  {cat.name} ({catItems.length})
                </h2>
                <span className="material-symbols-outlined text-[22px] text-brand-dark" aria-hidden="true">
                  {isCollapsed ? 'expand_more' : 'expand_less'}
                </span>
              </button>

              {!isCollapsed && (
                <div className="divide-y divide-brand-light">
                  {catItems.map((item) => {
                    const qtyInCart = getItemQtyInCart(item.id);
                    const hasCustom = item.variants.length > 0 || item.addons.length > 0;
                    return (
                      <div key={item.id} className="py-5 flex items-start justify-between gap-4">
                        {/* Left ~70%: FSSAI Indicator + Title + Price + Description */}
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span
                              aria-label={item.is_veg ? 'Veg' : 'Non-Veg'}
                              className={`inline-flex items-center justify-center w-4 h-4 rounded-sm border ${
                                item.is_veg ? 'border-success' : 'border-error'
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  item.is_veg ? 'bg-success' : 'bg-error'
                                }`}
                              />
                            </span>
                            {item.prep_time_minutes > 0 && (
                              <span className="font-label text-label-sm text-muted-text">
                                {item.prep_time_minutes} min{item.calories ? ` • ${item.calories} kcal` : ''}
                              </span>
                            )}
                          </div>
                          <h3 className="font-headline text-title-md text-brand-dark">{item.name}</h3>
                          <div className="font-headline text-label-lg text-brand-dark tabular-nums">
                            {formatMoney(item.price_minor)}
                          </div>
                          {item.description && (
                            <p className="font-body text-body-sm text-muted-text line-clamp-2 mt-0.5">
                              {item.description}
                            </p>
                          )}
                        </div>

                        {/* Right ~30%: Thumbnail + Overlapping ADD / Stepper */}
                        <div className="flex flex-col items-center shrink-0 w-28 sm:w-32">
                          <div className="w-28 h-24 sm:w-32 sm:h-28 rounded-xl overflow-hidden bg-surface-subtle border border-brand-light flex items-center justify-center">
                            {item.image_url ? (
                              <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="material-symbols-outlined text-[32px] text-muted-text" aria-hidden="true">lunch_dining</span>
                            )}
                          </div>
                          <div className="-mt-4 z-10">
                            {!item.is_available || !restaurant.is_open ? (
                              <span className="inline-block px-3 py-1 rounded-lg bg-surface border border-brand-light font-label text-label-sm text-muted-text shadow-sm">
                                Unavailable
                              </span>
                            ) : qtyInCart > 0 && !hasCustom ? (
                              <div className="inline-flex items-center bg-surface border border-brand-orange rounded-lg shadow-sm overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => stepSimpleItem(item.id, -1)}
                                  className="px-2.5 py-1 font-label text-label-md text-brand-orange hover:bg-orange-tint"
                                  aria-label="Decrease quantity"
                                >
                                  −
                                </button>
                                <span className="px-2 font-label text-label-md text-brand-dark tabular-nums">{qtyInCart}</span>
                                <button
                                  type="button"
                                  onClick={() => stepSimpleItem(item.id, 1)}
                                  className="px-2.5 py-1 font-label text-label-md text-brand-orange hover:bg-orange-tint"
                                  aria-label="Increase quantity"
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openCustomize(item)}
                                className="px-6 py-1.5 rounded-lg bg-surface border border-brand-light text-brand-orange font-label text-label-md shadow-sm hover:border-brand-orange transition-colors"
                              >
                                {qtyInCart > 0 ? `ADD (${qtyInCart})` : 'ADD'}
                              </button>
                            )}
                          </div>
                          {hasCustom && (
                            <span className="font-body text-[11px] text-muted-text mt-1">Customisable</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Floating Sticky Bottom View Cart Bar */}
      {cartCount > 0 && (
        <div className="fixed bottom-16 md:bottom-4 inset-x-0 z-40 px-gutter-md pointer-events-none">
          <div className="max-w-4xl mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={() => navigate('/cart')}
              className="w-full flex items-center justify-between px-5 py-3.5 rounded-2xl bg-brand-orange text-on-brand-orange shadow-lg hover:bg-orange-hover transition-colors"
            >
              <span className="font-label text-label-md tabular-nums">
                {cartCount === 1 ? '1 item' : `${cartCount} items`} • {formatMoney(cartSubtotal)}
              </span>
              <span className="inline-flex items-center gap-1 font-label text-label-md">
                View Cart
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Item Customization Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 bg-brand-dark/40 flex items-end sm:items-center justify-center p-0 sm:p-gutter-md">
          <div className="w-full sm:max-w-md bg-surface border border-brand-light rounded-t-2xl sm:rounded-2xl p-gutter-lg flex flex-col gap-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-headline text-headline-sm text-brand-dark">{selectedItem.name}</h3>
                <p className="font-label text-label-sm text-muted-text">{formatMoney(selectedItem.price_minor)}</p>
              </div>
              <button type="button" onClick={() => setSelectedItem(null)} className="text-muted-text hover:text-brand-dark">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {selectedItem.variants.length > 0 && (
              <div>
                <div className="font-label text-label-md text-brand-dark mb-2">Choose Size / Variant</div>
                <div className="flex flex-col gap-2">
                  {selectedItem.variants.map((v) => (
                    <label key={v.id} className="flex items-center justify-between p-3 rounded-xl bg-surface-subtle border border-brand-light cursor-pointer">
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
                    <label key={a.id} className="flex items-center justify-between p-3 rounded-xl bg-surface-subtle border border-brand-light cursor-pointer">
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
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md focus:border-brand-dark focus:ring-0"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="px-4 py-2.5 rounded-full bg-surface border border-brand-light font-label text-label-md text-brand-dark"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmAdd}
                className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover"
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
