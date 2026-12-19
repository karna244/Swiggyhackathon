import { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import type {
  AdminPolicyConfig,
  CampusDeal,
  CartItem,
  DeliveryLocation,
  FoodItem,
  GroupOrder,
  Hostel,
  IndividualOrder,
  NotificationItem,
  Restaurant,
  User,
} from './types';
import {
  apiRequest,
  extractGroupCode,
  getSocket,
  notifyCrossTabGroupsChanged,
  setAuthToken,
  subscribeCrossTabGroupsChanged,
} from './lib/api';
import { Header, type RoutePath } from './components/Header';
import { BrandLogo } from './components/BrandLogo';
import { AmbientBackdrop3D } from './components/AmbientBackdrop3D';
import { DEFAULT_DELIVERY_LOCATION } from './components/GoogleMapLocationPicker';
import { LoginBurstOverlay } from './components/LoginBurstOverlay';
import { ToastStack, type ToastMessage } from './components/Toast';
import { CartDrawer } from './components/CartDrawer';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { StudentHomePage } from './pages/StudentHomePage';
import { ExplorePage, RestaurantMenuPage } from './pages/ExplorePage';
import { GroupsHubPage } from './pages/GroupsHubPage';
import { CreateGroupPage } from './pages/CreateGroupPage';
import { GroupDetailPage } from './pages/GroupDetailPage';
import { CheckoutPage, type CheckoutContext } from './pages/CheckoutPage';
import { ConfirmationPage, OrdersPage, ProfilePage } from './pages/OrdersProfilePages';
import { PartnerPortalPage } from './pages/PartnerPortalPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

const DEFAULT_CLIENT_POLICY: AdminPolicyConfig = {
  defaultMinGroupSize: 5,
  basicTierMinSize: 3,
  minContributionMarginPct: 4,
  platformFeePerOrder: 6,
  packagingFeePerItem: 6,
  singleOrderDeliveryCost: 42,
  batchDeliveryBaseCost: 48,
  batchDeliveryPerExtraOrder: 3.5,
  paymentGatewayRate: 0.018,
  individualDeliveryFeeCharged: 35,
  groupDeliveryFeePerStudent: 9,
  maxGroupDiscountPct: 35,
};

export default function App() {
  const [route, setRoute] = useState<RoutePath>('landing');
  const [routeParam, setRouteParam] = useState<string>('');
  const [user, setUser] = useState<User | null>(null);

  const [hostels, setHostels] = useState<Hostel[]>([]);
  const [policy, setPolicy] = useState<AdminPolicyConfig>(DEFAULT_CLIENT_POLICY);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [deliveryLocation, setDeliveryLocation] = useState<DeliveryLocation>(() => {
    try {
      const saved = window.localStorage.getItem('cb_delivery_location');
      if (saved) {
        const parsed = JSON.parse(saved) as DeliveryLocation;
        if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number' && parsed.address) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_DELIVERY_LOCATION;
  });

  const [restaurants, setRestaurants] = useState<Array<Restaurant & { itemCount?: number; activeGroupsCount?: number; minGroupPrice?: number }>>([]);
  const [allItems, setAllItems] = useState<Array<FoodItem & { restaurantName?: string }>>([]);
  const [groups, setGroups] = useState<GroupOrder[]>([]);
  const [deals, setDeals] = useState<CampusDeal[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Active Restaurant Menu Cache
  const [menuData, setMenuData] = useState<{
    restaurant: Restaurant;
    items: FoodItem[];
    activeGroups: GroupOrder[];
  } | null>(null);

  // Solo Cart (explicitly NO group discount)
  const [cartOpen, setCartOpen] = useState(false);
  const [soloCartRest, setSoloCartRest] = useState<Restaurant | null>(null);
  const [soloCartItems, setSoloCartItems] = useState<CartItem[]>([]);

  // Create Group prefill
  const [createPrefill, setCreatePrefill] = useState<{ restaurantId?: string; itemId?: string }>({});

  // Checkout & Confirmation state
  const [checkoutCtx, setCheckoutCtx] = useState<CheckoutContext | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<IndividualOrder | null>(null);

  // Login celebration overlay
  const [loginCelebrationUser, setLoginCelebrationUser] = useState<User | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const notify = useCallback((tone: 'success' | 'error' | 'info', title: string, description?: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const navigate = useCallback((target: RoutePath, param?: string) => {
    setRoute(target);
    setRouteParam(param || '');
    if (target === 'group-detail' && param) {
      window.location.hash = `group/${param}`;
    } else if (target === 'restaurant' && param) {
      window.location.hash = `restaurant/${param}`;
    } else {
      window.location.hash = target === 'landing' ? '' : target;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Load initial public catalog data
  const refreshCatalog = useCallback(async () => {
    try {
      const [campRes, restRes, grpRes, dealRes, itemRes] = await Promise.all([
        apiRequest<{ hostels: Hostel[]; policy: AdminPolicyConfig }>('/api/campuses'),
        apiRequest<{ restaurants: Array<Restaurant & { itemCount?: number; activeGroupsCount?: number; minGroupPrice?: number }> }>('/api/restaurants'),
        apiRequest<{ groups: GroupOrder[]; policy: AdminPolicyConfig }>('/api/groups'),
        apiRequest<{ deals: CampusDeal[] }>('/api/deals'),
        apiRequest<{ items: Array<FoodItem & { restaurantName?: string }> }>('/api/items'),
      ]);
      setHostels(campRes.hostels);
      setPolicy(campRes.policy);
      setRestaurants(restRes.restaurants);
      setGroups(grpRes.groups);
      setDeals(dealRes.deals);
      setAllItems(itemRes.items);
    } catch {
      notify('error', 'Could not load CampusBite server data');
    }
  }, [notify]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const resolveInviteHash = useCallback(async (rawHash: string) => {
    const h = rawHash.replace(/^#/, '');
    if (h.startsWith('code/')) {
      const code = extractGroupCode(h.slice(5));
      if (!code) return;
      try {
        const res = await apiRequest<{ group: GroupOrder; matchedBy?: string }>(
          `/api/groups/code/${encodeURIComponent(code)}`
        );
        setRoute('group-detail');
        setRouteParam(res.group.id);
        setGroups((prev) =>
          prev.some((g) => g.id === res.group.id)
            ? prev.map((g) => (g.id === res.group.id ? res.group : g))
            : [res.group, ...prev]
        );
        notify('info', `Joined live room via code ${res.group.code}`, res.group.title);
      } catch (err) {
        setRoute('join-group');
        setRouteParam('');
        notify('error', (err as Error).message || `Could not find group code ${code}`);
      }
      return;
    }
    if (h.startsWith('group/')) {
      setRoute('group-detail');
      setRouteParam(h.slice(6));
    } else if (h.startsWith('restaurant/')) {
      setRoute('restaurant');
      setRouteParam(h.slice(11));
    }
  }, [notify]);

  const refreshGroupsOnly = useCallback(() => {
    apiRequest<{ groups: GroupOrder[] }>('/api/groups')
      .then((res) => {
        setGroups(() => {
          const seen = new Set<string>();
          return res.groups.filter((g) => {
            if (seen.has(g.id)) return false;
            seen.add(g.id);
            return true;
          });
        });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshCatalog();
    // Parse deep link invite hash (#code/<CODE>, #group/<id>, or #restaurant/<id>) on initial load
    if (window.location.hash) {
      resolveInviteHash(window.location.hash);
    }
    const onHashChange = () => {
      if (window.location.hash.startsWith('#code/') || window.location.hash.startsWith('#group/')) {
        resolveInviteHash(window.location.hash);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [refreshCatalog, resolveInviteHash]);

  // Real-time Socket.IO + cross-tab BroadcastChannel/focus sync for group updates & notifications
  useEffect(() => {
    const socket = getSocket();
    const onMenuUpdated = () => {
      apiRequest<{ items: Array<FoodItem & { restaurantName?: string }> }>('/api/items')
        .then((res) => setAllItems(res.items))
        .catch(() => {});
    };
    const onNewNotif = (notif: NotificationItem) => {
      setNotifications((prev) =>
        prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev]
      );
      notify('info', notif.title, notif.message);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshGroupsOnly();
    };
    const onFocus = () => refreshGroupsOnly();
    const unsubCrossTab = subscribeCrossTabGroupsChanged(() => refreshGroupsOnly());

    socket.on('groups:list_updated', refreshGroupsOnly);
    socket.on('menu:updated', onMenuUpdated);
    socket.on('notification:new', onNewNotif);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      socket.off('groups:list_updated', refreshGroupsOnly);
      socket.off('menu:updated', onMenuUpdated);
      socket.off('notification:new', onNewNotif);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      unsubCrossTab();
    };
  }, [notify, refreshGroupsOnly]);

  // Join personal notification room when authenticated
  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    socket.emit('room:join', { room: `user:${user.id}` });
    apiRequest<{ notifications: NotificationItem[] }>('/api/notifications')
      .then((res) => setNotifications(res.notifications))
      .catch(() => {});
    return () => {
      socket.emit('room:leave', { room: `user:${user.id}` });
    };
  }, [user]);

  // Load restaurant menu when route === 'restaurant'
  useEffect(() => {
    if (route !== 'restaurant' || !routeParam) return;
    apiRequest<{ restaurant: Restaurant; items: FoodItem[]; activeGroups: GroupOrder[] }>(
      `/api/restaurants/${routeParam}`
    )
      .then((res) => setMenuData(res))
      .catch(() => notify('error', 'Could not load restaurant menu'));
  }, [route, routeParam, notify]);

  const handleChangeDeliveryLocation = async (next: DeliveryLocation) => {
    setDeliveryLocation(next);
    try {
      window.localStorage.setItem('cb_delivery_location', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    if (user) {
      try {
        const res = await apiRequest<{ user: User }>('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ deliveryLocation: next }),
        });
        setUser(res.user);
      } catch {
        // Keep local preference active
      }
    }
  };

  const handleAuthenticated = (u: User) => {
    setUser(u);
    if (u.deliveryLocation) setDeliveryLocation(u.deliveryLocation);
    setLoginCelebrationUser(u);
    if (u.role === 'admin') navigate('admin');
    else if (u.role === 'restaurant') navigate('partner');
    else navigate('home');
  };

  const handleQuickDemoLogin = async (role: 'student' | 'restaurant' | 'admin') => {
    const creds =
      role === 'admin'
        ? { email: 'admin@swiggy.demo', password: 'Admin@123' }
        : role === 'restaurant'
          ? { email: 'partner@paradise.demo', password: 'Partner@123' }
          : { email: 'aarav@bti.edu.in', password: 'Student@123' };
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(creds),
      });
      setAuthToken(res.token);
      notify('success', `Signed in as ${res.user.name}`);
      handleAuthenticated(res.user);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    setNotifications([]);
    setSoloCartItems([]);
    setSoloCartRest(null);
    navigate('landing');
    notify('info', 'Signed out');
  };

  const handleToggleFavourite = async (foodItemId: string) => {
    if (!user) {
      navigate('auth');
      return;
    }
    try {
      const res = await apiRequest<{ favourites: string[] }>('/api/favourites/toggle', {
        method: 'POST',
        body: JSON.stringify({ foodItemId }),
      });
      setUser({ ...user, favourites: res.favourites });
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleAddSoloItem = (rest: Restaurant, item: CartItem) => {
    if (soloCartRest && soloCartRest.id !== rest.id && soloCartItems.length > 0) {
      setSoloCartItems([item]);
      setSoloCartRest(rest);
      notify('info', `Cart switched to ${rest.name}`, 'Standard solo pricing applies.');
    } else {
      setSoloCartRest(rest);
      setSoloCartItems((prev) => {
        const idx = prev.findIndex((i) => i.foodItemId === item.foodItemId);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
          return copy;
        }
        return [...prev, item];
      });
      notify('info', `Added ${item.name} to Solo Cart`, 'No group discount applied on solo orders.');
    }
    setCartOpen(true);
  };

  const handleUpdateSoloQty = (foodItemId: string, delta: number) => {
    setSoloCartItems((prev) =>
      prev
        .map((i) => (i.foodItemId === foodItemId ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const handleStartGroupWithItem = (restaurantId: string, itemId: string) => {
    setCreatePrefill({ restaurantId, itemId });
    navigate('create-group');
  };

  const handleStartGroupCheckout = (group: GroupOrder) => {
    if (!user) {
      navigate('auth');
      return;
    }
    const participant = group.participants.find((p) => p.userId === user.id);
    if (!participant) return;
    const rest = restaurants.find((r) => r.id === group.restaurantId);
    setCheckoutCtx({
      mode: 'group',
      group,
      restaurant: rest,
      items: participant.items,
    });
    navigate('checkout');
  };

  const cartCount = soloCartItems.reduce((s, i) => s + i.quantity, 0);

  return (
    <APIProvider
      apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''}
      libraries={['places', 'routes', 'marker']}
      language="en"
      region="IN"
    >
      <div className="relative min-h-screen flex flex-col text-[#1C1917] isolate">
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        <AmbientBackdrop3D />

        <Header
          route={route}
          navigate={navigate}
          user={user}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
        />

        <main className="flex-1">
          {route === 'landing' && (
            <LandingPage
              groups={groups}
              navigate={navigate}
              onQuickDemoLogin={handleQuickDemoLogin}
            />
          )}

          {route === 'auth' && (
            <AuthPage
              deliveryLocation={deliveryLocation}
              onChangeDeliveryLocation={handleChangeDeliveryLocation}
              onAuthenticated={handleAuthenticated}
              onNotify={notify}
            />
          )}

          {route === 'home' && (
            <StudentHomePage
              user={user}
              deliveryLocation={deliveryLocation}
              onChangeDeliveryLocation={handleChangeDeliveryLocation}
              groups={groups}
              deals={deals}
              allItems={allItems}
              onToggleFavourite={handleToggleFavourite}
              navigate={navigate}
            />
          )}

        {route === 'explore' && (
          <ExplorePage restaurants={restaurants} navigate={navigate} />
        )}

        {route === 'restaurant' && menuData && (
          <RestaurantMenuPage
            restaurant={menuData.restaurant}
            items={menuData.items}
            activeGroups={menuData.activeGroups}
            user={user}
            onAddIndividualItem={handleAddSoloItem}
            onToggleFavourite={handleToggleFavourite}
            onStartGroupWithItem={handleStartGroupWithItem}
            navigate={navigate}
          />
        )}

        {(route === 'groups' || route === 'join-group') && (
          <GroupsHubPage
            groups={groups}
            user={user}
            initialFocusJoin={route === 'join-group'}
            navigate={navigate}
            onNotify={notify}
          />
        )}

        {route === 'create-group' && (
          <CreateGroupPage
            user={user}
            restaurants={restaurants}
            hostels={hostels}
            allItems={allItems}
            deliveryLocation={deliveryLocation}
            onChangeDeliveryLocation={handleChangeDeliveryLocation}
            preselectedRestaurantId={createPrefill.restaurantId}
            preselectedItemId={createPrefill.itemId}
            navigate={navigate}
            onGroupCreated={(g) => {
              setGroups((prev) => [g, ...prev.filter((x) => x.id !== g.id)]);
              notifyCrossTabGroupsChanged(g.id);
              navigate('group-detail', g.id);
            }}
            onNotify={notify}
          />
        )}

        {route === 'group-detail' && routeParam && (
          <GroupDetailPage
            groupId={routeParam}
            user={user}
            deliveryLocation={deliveryLocation}
            navigate={navigate}
            onStartGroupCheckout={handleStartGroupCheckout}
            onNotify={notify}
          />
        )}

        {route === 'checkout' && checkoutCtx && (
          <CheckoutPage
            context={checkoutCtx}
            policy={policy}
            user={user}
            hostels={hostels}
            deliveryLocation={deliveryLocation}
            onChangeDeliveryLocation={handleChangeDeliveryLocation}
            onOrderConfirmed={(ord) => {
              setConfirmedOrder(ord);
              if (checkoutCtx.mode === 'individual') {
                setSoloCartItems([]);
                setSoloCartRest(null);
              }
              navigate('confirmation', ord.id);
            }}
            navigate={navigate}
            onNotify={notify}
          />
        )}

        {route === 'confirmation' && confirmedOrder && (
          <ConfirmationPage
            order={confirmedOrder}
            deliveryLocation={deliveryLocation}
            navigate={navigate}
          />
        )}

        {route === 'orders' && (
          <OrdersPage user={user} deliveryLocation={deliveryLocation} navigate={navigate} />
        )}

        {route === 'profile' && (
          <ProfilePage
            user={user}
            deliveryLocation={deliveryLocation}
            onChangeDeliveryLocation={handleChangeDeliveryLocation}
            allItems={allItems}
            notifications={notifications}
            onMarkAllRead={() => {
              apiRequest('/api/notifications/read-all', { method: 'PATCH' }).catch(() => {});
              setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
            }}
            onSignOut={handleSignOut}
            navigate={navigate}
            onNotify={notify}
          />
        )}

        {(route === 'partner' || route === 'partner-menu') && (
          <PartnerPortalPage
            user={user}
            activeTab={route === 'partner-menu' ? 'menu' : 'overview'}
            onTabChange={(t) => navigate(t === 'menu' ? 'partner-menu' : 'partner')}
            navigate={navigate}
            onNotify={notify}
          />
        )}

        {route === 'admin' && (
          <AdminDashboardPage user={user} navigate={navigate} onNotify={notify} />
        )}
      </main>

      <footer className="border-t border-[#E8E3DC]/90 bg-white/85 backdrop-blur-sm mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#665F57]">
          <div>
            <BrandLogo size="sm" />
            <p className="mt-2">
              Simulated hackathon prototype demonstrating collective hostel food ordering and unit-economics sustainability.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium">
            <button onClick={() => navigate('home')} className="hover:text-[#1C1917]">Student App</button>
            <button onClick={() => navigate('groups')} className="hover:text-[#1C1917]">Group Orders</button>
            <button onClick={() => navigate('partner')} className="hover:text-[#1C1917]">Partner Portal</button>
            <button onClick={() => navigate('admin')} className="hover:text-[#1C1917]">Admin Analytics</button>
          </div>
        </div>
      </footer>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        restaurant={soloCartRest}
        items={soloCartItems}
        onUpdateQty={handleUpdateSoloQty}
        onClear={() => {
          setSoloCartItems([]);
          setSoloCartRest(null);
        }}
        onCheckoutSolo={() => {
          setCartOpen(false);
          if (!user) {
            navigate('auth');
            return;
          }
          setCheckoutCtx({
            mode: 'individual',
            restaurant: soloCartRest || undefined,
            items: soloCartItems,
          });
          navigate('checkout');
        }}
        onStartGroupInstead={() => {
          setCartOpen(false);
          if (soloCartRest && soloCartItems[0]) {
            handleStartGroupWithItem(soloCartRest.id, soloCartItems[0].foodItemId);
          } else {
            navigate('create-group');
          }
        }}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {loginCelebrationUser && (
        <LoginBurstOverlay
          user={loginCelebrationUser}
          hostelName={deliveryLocation.address.split(',')[0]}
          onComplete={() => setLoginCelebrationUser(null)}
        />
      )}
      </div>
    </APIProvider>
  );
}
