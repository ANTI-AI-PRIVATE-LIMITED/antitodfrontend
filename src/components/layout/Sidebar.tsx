import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListFilter,
  Search,
  Star,
  X,
} from 'lucide-react';
import { BOTTOM_ITEMS, NAV_GROUPS, VISIBLE_NAV_GROUPS, canonicalViewId, isNavItemAllowed, isPreview, isVisible, type NavGroup, type NavItem } from '../../data/navigation';
import { routeForView } from '../../data/routes';
import { useAuth } from '../../../contexts/AuthContext';
import {
  getStatusPresentation,
  serviceHealthService,
  type ServiceHealthSnapshot,
} from '../../../api/services/serviceHealthService';

interface SidebarProps {
  activeView: string;
  collapsed: boolean;
  onToggle: () => void;
  onNavigate: (viewId: string) => void;
  onOpenSearch: () => void;
}

interface SidebarItemProps {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  favorite: boolean;
  onNavigate: (viewId: string) => void;
  onToggleFavorite: (viewId: string) => void;
}

const STORAGE_KEY = 'antitode_sidebar_groups';
const FAVORITES_KEY = 'antitode_favorites';

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function SidebarItem({ item, active, collapsed, favorite, onNavigate, onToggleFavorite }: SidebarItemProps) {
  const Icon = item.icon;
  const preview = isPreview(item);

  return (
    <div
      className={`at-sidebar-item-wrap ${active ? 'is-active' : ''} ${preview ? 'is-preview' : ''}`}
      data-tour={`nav-${item.id}`}
    >
      <button
        type="button"
        className={`at-sidebar-item ${active ? 'is-active' : ''}`}
        onClick={() => onNavigate(item.id)}
        title={collapsed ? `${item.label}${preview ? ' (Preview)' : ''} • ${routeForView(item.id)}` : item.label}
        aria-label={item.label}
        aria-current={active ? 'page' : undefined}
      >
        <span className="at-sidebar-item-icon"><Icon size={16} strokeWidth={active ? 2.1 : 1.8} /></span>
        {!collapsed && (
          <>
            <span className="at-sidebar-item-label">{item.label}</span>
            {preview && <span className="at-sidebar-preview-badge">Preview</span>}
          </>
        )}
      </button>

      {!collapsed && (
        <button
          type="button"
          className={`at-sidebar-favorite ${favorite ? 'is-favorite' : ''}`}
          onClick={(event) => {
            event.stopPropagation();
            onToggleFavorite(item.id);
          }}
          title={favorite ? `Remove ${item.label} from favorites` : `Favorite ${item.label}`}
          aria-label={favorite ? `Remove ${item.label} from favorites` : `Favorite ${item.label}`}
        >
          <Star size={12} fill={favorite ? 'currentColor' : 'none'} />
        </button>
      )}
    </div>
  );
}

function SidebarGroup({
  group,
  collapsed,
  groupCollapsed,
  activeView,
  favorites,
  onToggleGroup,
  onNavigate,
  onToggleFavorite,
}: {
  group: NavGroup;
  collapsed: boolean;
  groupCollapsed: boolean;
  activeView: string;
  favorites: string[];
  onToggleGroup: (title: string) => void;
  onNavigate: (viewId: string) => void;
  onToggleFavorite: (viewId: string) => void;
}) {
  const activeCanonical = canonicalViewId(activeView);
  const hasActive = group.items.some((item) => item.id === activeCanonical);

  if (collapsed) {
    return (
      <section className={`at-sidebar-group at-sidebar-group-collapsed ${hasActive ? 'has-active' : ''}`}>
        <div className="at-sidebar-group-items">
          {group.items.map((item) => (
            <SidebarItem
              key={item.id}
              item={item}
              active={item.id === activeCanonical}
              collapsed={true}
              favorite={favorites.includes(item.id)}
              onNavigate={onNavigate}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="at-sidebar-group">
      <button
        type="button"
        className={`at-sidebar-group-title ${hasActive ? 'has-active' : ''}`}
        aria-expanded={!groupCollapsed}
        onClick={() => onToggleGroup(group.title)}
      >
        <span>{group.title}</span>
        <ChevronDown size={13} className={groupCollapsed ? 'is-collapsed' : ''} />
      </button>

      {!groupCollapsed && (
        <div className="at-sidebar-group-items">
          {group.items.map((item) => (
            <SidebarItem
              key={item.id}
              item={item}
              active={item.id === activeCanonical}
              collapsed={false}
              favorite={favorites.includes(item.id)}
              onNavigate={onNavigate}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default function Sidebar({ activeView, collapsed, onToggle, onNavigate, onOpenSearch }: SidebarProps) {
  const [hoverPeek, setHoverPeek] = useState(false);
  const [autoPeek, setAutoPeek] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth > 900;
  });
  const [menuSearch, setMenuSearch] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>(() => readStored(STORAGE_KEY, []));
  const [favorites, setFavorites] = useState<string[]>(() => readStored(FAVORITES_KEY, []));
  const searchRef = useRef<HTMLInputElement>(null);
  const hoverCloseTimer = useRef<number | null>(null);
  const hoverSuppressedUntil = useRef(0);
  const activeCanonical = canonicalViewId(activeView);
  const { permissions, permissionsLoaded, admin, account, isDemo } = useAuth();
  const isCustomer = Boolean(admin?.CustomerID || account?.CustomerID);
  const isPlatformStaff = !isDemo && permissionsLoaded && !isCustomer;
  const [healthSnapshot, setHealthSnapshot] = useState<ServiceHealthSnapshot>(() =>
    serviceHealthService.getCached()
  );

  useEffect(() => {
    if (!isPlatformStaff) return;
    const unsubscribe = serviceHealthService.subscribe(setHealthSnapshot);
    serviceHealthService.fetchHealth(false);
    return unsubscribe;
  }, [isPlatformStaff]);

  const statusUi = getStatusPresentation(healthSnapshot.report, {
    error: healthSnapshot.error,
    isDemo,
    isCustomer,
  });

  const itemAllowed = (item: NavItem) =>
    isNavItemAllowed(item, { permissions, permissionsLoaded, isDemo, isCustomer });

  const visuallyExpanded = !collapsed || (autoPeek && hoverPeek);

  const filteredGroups = useMemo(() => {
    const value = menuSearch.trim().toLowerCase();

    return VISIBLE_NAV_GROUPS
      .map((group) => ({
        ...group,
        items: group.items
          .filter(itemAllowed)
          .filter((item) => (value ? `${item.label} ${item.desc}`.toLowerCase().includes(value) : true)),
      }))
      .filter((group) => group.items.length > 0);
  }, [menuSearch, permissions, permissionsLoaded, isDemo, isCustomer]);

  const favoriteItems = useMemo(() => {
    const all = NAV_GROUPS.flatMap((group) => group.items).filter(isVisible).filter(itemAllowed);
    return favorites.map((id) => all.find((item) => item.id === id)).filter(Boolean) as NavItem[];
  }, [favorites, permissions, permissionsLoaded, isDemo, isCustomer]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(collapsedGroups));
  }, [collapsedGroups]);

  useEffect(() => {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    if (!autoPeek) {
      setHoverPeek(false);
    }
  }, [autoPeek, collapsed]);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 901px)');

    const syncBreakpoint = () => {
      const desktop = media.matches;

      setAutoPeek(desktop);

      if (!desktop) {
        setHoverPeek(false);
      }
    };

    syncBreakpoint();

    media.addEventListener('change', syncBreakpoint);

    return () => {
      media.removeEventListener('change', syncBreakpoint);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (hoverCloseTimer.current !== null) {
        window.clearTimeout(hoverCloseTimer.current);
      }
    };
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const activeEl = document.activeElement as HTMLElement | null;
      const isEditable =
        activeEl?.tagName === 'INPUT' ||
        activeEl?.tagName === 'TEXTAREA' ||
        activeEl?.tagName === 'SELECT' ||
        Boolean(activeEl?.isContentEditable);
      const hasOpenOverlay = Boolean(document.querySelector('[role="dialog"], .at-command-overlay'));

      if (event.key === '/' && !isEditable && !hasOpenOverlay) {
        event.preventDefault();
        if (visuallyExpanded) searchRef.current?.focus();
        else onOpenSearch();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onOpenSearch, visuallyExpanded]);

  const toggleGroup = (title: string) => {
    setCollapsedGroups((current) => current.includes(title)
      ? current.filter((entry) => entry !== title)
      : [...current, title]);
  };

  const toggleFavorite = (id: string) => {
    setFavorites((current) => {
      const next = current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
      window.dispatchEvent(new Event('antitode-favorites-changed'));
      return next;
    });
  };

  const clearHoverCloseTimer = () => {
    if (hoverCloseTimer.current !== null) {
      window.clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
  };

  const handleSidebarEnter = () => {
    if (!autoPeek || !collapsed) return;

    clearHoverCloseTimer();

    if (Date.now() < hoverSuppressedUntil.current) {
      return;
    }

    setHoverPeek(true);
  };

  const handleSidebarMove = () => {
    if (!autoPeek || !collapsed) return;

    clearHoverCloseTimer();

    if (Date.now() < hoverSuppressedUntil.current) {
      return;
    }

    /*
     * Important:
     * After clicking the collapse button the pointer may still be
     * physically inside the sidebar. mouseenter will not fire again.
     * Pointer movement gives us a second reliable way to trigger peek.
     */
    if (!hoverPeek) {
      setHoverPeek(true);
    }
  };

  const handleSidebarLeave = () => {
    if (!autoPeek || document.activeElement === searchRef.current) return;

    hoverSuppressedUntil.current = 0;

    clearHoverCloseTimer();

    hoverCloseTimer.current = window.setTimeout(() => {
      setHoverPeek(false);
      hoverCloseTimer.current = null;
    }, 120);
  };

  return (
    <aside aria-label="Workspace navigation"
      onKeyDown={(event) => {
        if (!autoPeek && event.key === 'Escape' && !menuSearch) {
          onToggle();
          document.querySelector<HTMLButtonElement>('.at-header-menu')?.focus();
        }
      }}
      className={`at-sidebar ${!visuallyExpanded ? 'is-collapsed' : ''} ${
        hoverPeek ? 'is-peeked' : ''
      } ${autoPeek && collapsed ? 'is-auto-peek' : ''}`}
      onPointerEnter={handleSidebarEnter}
      onPointerMove={handleSidebarMove}
      onPointerLeave={handleSidebarLeave}
    >
      <div className="at-sidebar-top">
        <div className="at-sidebar-brand-row">
          <button type="button" className="at-sidebar-brand" onClick={() => onNavigate('dashboard')} title="Open dashboard">
            <img className="at-sidebar-brand-logo" src="/logo-mark.png" alt="" width={30} height={30} />
            {visuallyExpanded && (
              <span className="at-sidebar-brand-copy">
                <strong>Antitode</strong>
              </span>
            )}
          </button>

          <button
            type="button"
            className="at-sidebar-collapse-button"
            onClick={() => {
              hoverSuppressedUntil.current = Date.now() + 220;
              clearHoverCloseTimer();
              setHoverPeek(false);
              onToggle();
            }}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <span
              className={`at-sidebar-toggle-icon ${
                collapsed ? 'is-collapsed' : ''
              }`}
            >
              <ChevronLeft size={16} />
            </span>
            <span className="at-sidebar-mobile-close-icon" aria-hidden="true">
              <X size={16} />
            </span>
          </button>
        </div>

        

        {visuallyExpanded ? (
          <div className="at-sidebar-search-row">
            <ListFilter size={16} />
            <input
              ref={searchRef}
              onBlur={(event) => {
                if (!event.currentTarget.closest('aside')?.matches(':hover')) handleSidebarLeave();
              }}
              value={menuSearch}
              onChange={(event) => setMenuSearch(event.target.value)}
              placeholder="Filter navigation"
              onKeyDown={(event) => { if (event.key === "Escape") setMenuSearch(""); }}
              aria-label="Search modules"
            />
            {menuSearch ? (
              <button type="button" onClick={() => setMenuSearch('')} aria-label="Clear module search">
                <X size={13} />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </div>
        ) : (
          <button type="button" className="at-sidebar-search-collapsed" onClick={onOpenSearch} aria-label="Open global search" title="Search modules">
            <Search size={15} />
          </button>
        )}
      </div>

      <div className="at-sidebar-scroll">
        {favoriteItems.length > 0 && !menuSearch && (
          <section className="at-sidebar-group at-sidebar-favorites">
            <div className="at-sidebar-group-title static-title">
              {visuallyExpanded ? <span>Favorites</span> : <Star size={12} fill="currentColor" />}
            </div>
            <div className="at-sidebar-group-items">
              {favoriteItems.map((item) => (
                <SidebarItem
                  key={item.id}
                  item={item}
                  active={item.id === activeCanonical}
                  collapsed={!visuallyExpanded}
                  favorite
                  onNavigate={onNavigate}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </div>
          </section>
        )}

        {menuSearch.trim() && !filteredGroups.length && visuallyExpanded && (
          <p className="nav-empty" role="status">No matching modules</p>
        )}
        {filteredGroups.map((group) => (
          <SidebarGroup
            key={group.title}
            group={group}
            collapsed={!visuallyExpanded}
            groupCollapsed={!menuSearch.trim() && collapsedGroups.includes(group.title)}
            activeView={activeView}
            favorites={favorites}
            onToggleGroup={toggleGroup}
            onNavigate={onNavigate}
            onToggleFavorite={toggleFavorite}
          />
        ))}
      </div>

      <div className="at-sidebar-bottom">
        {BOTTOM_ITEMS.map((item) => (
          <SidebarItem
            key={item.id}
            item={item}
            active={activeCanonical === item.id}
            collapsed={!visuallyExpanded}
            favorite={favorites.includes(item.id)}
            onNavigate={onNavigate}
            onToggleFavorite={toggleFavorite}
          />
        ))}

        {visuallyExpanded && (
          isPlatformStaff ? (
            <button
              type="button"
              onClick={() => onNavigate('service_health')}
              className={`at-sidebar-status-card at-sidebar-status-card--button is-${statusUi.tone}`}
              title={healthSnapshot.report?.summary || 'Open Service Health'}
            >
              <div className="at-sidebar-status-head">
                <span className="at-sidebar-status-dot" />
                <span>{statusUi.sidebarTitle}</span>
                <ChevronRight size={15} />
              </div>
              <span>{statusUi.sidebarSubtitle}</span>
            </button>
          ) : (
            <div className={`at-sidebar-status-card is-${statusUi.tone}`}>
              <div className="at-sidebar-status-head">
                <span className="at-sidebar-status-dot" />
                <span>{statusUi.sidebarTitle}</span>
              </div>
              <span>{statusUi.sidebarSubtitle}</span>
            </div>
          )
        )}
      </div>
    </aside>
  );
}

