import { ShoppingBag, Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { User } from '../types';
import { BrandLogo } from './BrandLogo';

export type RoutePath =
  | 'landing'
  | 'auth'
  | 'home'
  | 'explore'
  | 'restaurant'
  | 'groups'
  | 'create-group'
  | 'join-group'
  | 'group-detail'
  | 'checkout'
  | 'confirmation'
  | 'orders'
  | 'profile'
  | 'partner'
  | 'partner-menu'
  | 'admin';

interface HeaderProps {
  route: RoutePath;
  navigate: (r: RoutePath, param?: string) => void;
  user: User | null;
  cartCount: number;
  onOpenCart: () => void;
}

export function Header({ route, navigate, user, cartCount, onOpenCart }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ label: string; route: RoutePath; active: boolean }> =
    user?.role === 'admin'
      ? [
          { label: 'Admin Analytics', route: 'admin', active: route === 'admin' },
          { label: 'Group Orders', route: 'groups', active: route === 'groups' || route === 'group-detail' },
          { label: 'Explore Food', route: 'explore', active: route === 'explore' || route === 'restaurant' },
          { label: 'Partner View', route: 'partner', active: route === 'partner' || route === 'partner-menu' },
        ]
      : user?.role === 'restaurant'
        ? [
            { label: 'Dashboard', route: 'partner', active: route === 'partner' },
            { label: 'Menu Manager', route: 'partner-menu', active: route === 'partner-menu' },
            { label: 'Group Orders', route: 'groups', active: route === 'groups' || route === 'group-detail' },
            { label: 'Student View', route: 'home', active: route === 'home' },
          ]
        : [
            {
              label: 'Group Orders',
              route: 'groups',
              active: route === 'groups' || route === 'group-detail' || route === 'join-group' || route === 'create-group',
            },
            { label: 'Explore Food', route: 'explore', active: route === 'explore' || route === 'restaurant' },
            { label: 'My Orders', route: 'orders', active: route === 'orders' },
            { label: 'Profile', route: 'profile', active: route === 'profile' },
          ];

  const handleNav = (target: RoutePath) => {
    setMobileOpen(false);
    navigate(target);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E8E3DC]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single-line Brand wordmark */}
        <button
          onClick={() =>
            handleNav(
              user?.role === 'admin'
                ? 'admin'
                : user?.role === 'restaurant'
                  ? 'partner'
                  : user
                    ? 'home'
                    : 'landing'
            )
          }
          className="whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FC8019] rounded-xl"
        >
          <BrandLogo size="md" />
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#665F57]">
          {navItems.map((item) => (
            <button
              key={item.route}
              onClick={() => handleNav(item.route)}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                item.active
                  ? 'text-[#1C1917] border-[#FC8019]'
                  : 'border-transparent hover:text-[#1C1917]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Primary action + Cart affordance */}
        <div className="flex items-center gap-3 shrink-0">
          {(!user || user.role === 'student') && (
            <button
              onClick={onOpenCart}
              aria-label={`Open cart (${cartCount} items)`}
              className="relative inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E8E3DC] text-[#1C1917] hover:bg-[#FAF9F7] transition-colors shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-[#FC8019] text-white text-[11px] font-mono font-semibold flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              )}
            </button>
          )}

          {user ? (
            <button
              onClick={() =>
                handleNav(
                  user.role === 'admin'
                    ? 'admin'
                    : user.role === 'restaurant'
                      ? 'partner'
                      : 'create-group'
                )
              }
              className="hidden sm:inline-flex items-center px-4 py-2 text-sm font-semibold text-white bg-[#FC8019] hover:bg-[#E56E0C] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {user.role === 'admin'
                ? 'Open Admin'
                : user.role === 'restaurant'
                  ? 'Partner Hub'
                  : 'Create Group'}
            </button>
          ) : (
            <button
              onClick={() => handleNav('auth')}
              className="inline-flex items-center px-4 py-2 text-sm font-semibold text-white bg-[#FC8019] hover:bg-[#E56E0C] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}

          <button
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E8E3DC] text-[#1C1917]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E8E3DC] bg-white px-4 py-3 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.route}
              onClick={() => handleNav(item.route)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                item.active ? 'bg-[#FFF4EB] text-[#FC8019]' : 'text-[#1C1917] hover:bg-[#FAF9F7]'
              }`}
            >
              {item.label}
            </button>
          ))}
          {user?.role === 'student' && (
            <button
              onClick={() => handleNav('create-group')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold bg-[#FC8019] text-white mt-2"
            >
              Create Group Order
            </button>
          )}
        </div>
      )}
    </header>
  );
}
