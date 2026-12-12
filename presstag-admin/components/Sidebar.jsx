/// components/Sidebar.jsx | This component renders the sidebar navigation for the PressTag admin dashboard. It includes links to different sections of the admin panel, a theme toggle button, and a user profile section. The sidebar supports collapsing and expanding, as well as highlighting the active page.///
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as LucideIcons from "lucide-react";
import { useTheme } from "../app/context/ThemeContext";
import { useUser } from "../app/context/UserContext";
import { getTenantId } from "../lib/api";
import { getImageUrl } from "../lib/imageHelper";
import { normalizeRole, canAccessSettings } from "../utils/permissions";
import useIsPhone, { OPEN_MENU_EVENT } from "../lib/useIsPhone";
import InstallAppButton from "./phone/InstallApp";

const {
  Archive,
  Menu,
  ChevronRight,
  Home,
  FileText,
  Image,
  Layers,
  Settings,
  Users,
  Tag,
  Folder,
  Megaphone,
  CheckCircle,
  Clock,
  Edit,
  Zap,
  X,
  Sun,
  Moon,
  LogOut,
  Mail,
  Bell,
  Share2,
  Send,
} = LucideIcons;

export default function Sidebar() {
  const pathname = usePathname();
  const [collapsedState, setCollapsed] = useState(false);
  // Phones: the menu is a drawer that slides over the page. It is never folded to a rail.
  const isPhone = useIsPhone();
  const [phoneOpen, setPhoneOpen] = useState(false);
  const collapsed = collapsedState && !isPhone;
  useEffect(() => {
    const open = () => setPhoneOpen(true);
    window.addEventListener(OPEN_MENU_EVENT, open);
    return () => window.removeEventListener(OPEN_MENU_EVENT, open);
  }, []);
  useEffect(() => {
    setPhoneOpen(false);
  }, [pathname]);
  const [openMenus, setOpenMenus] = useState({});
  const { isDark, toggleTheme } = useTheme();
  const { user, logout } = useUser();
  const role = normalizeRole(user?.role);
  const [tenantBranding, setTenantBranding] = useState({ siteTitle: "", logo: "" });
  const [logoError, setLogoError] = useState(false);

  const toggleSubmenu = (key) => {
    setOpenMenus((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const menuItems = [
    { label: "Home", href: "/", icon: Home },
    {
      label: "Posts",
      icon: FileText,
      submenu: [
        { label: "Published", href: "/posts/published", icon: CheckCircle },
        { label: "LIVE", href: "/posts/live-blog", icon: Zap },
        { label: "Pending Approval", href: "/posts/pending-approval", icon: Clock },
        { label: "Drafts", href: "/posts/drafts", icon: Edit },
        { label: "Custom Pages", href: "/posts/custom-page", icon: FileText },
        ...(role === 'admin' || role === 'editor' ? [{ label: "Archived", href: "/posts/archived", icon: Archive }] : []),
      ],
    },
    {
      label: "Media",
      icon: Image,
      submenu: [
        { label: "Images", href: "/media/images", icon: Folder },
        { label: "Files", href: "/media/files", icon: Folder },
      ],
    },
    {
      label: "Sections",
      icon: Layers,
      submenu: [
        { label: "Categories", href: "/categories", icon: Tag },
        { label: "Tags", href: "/tags", icon: Tag },
      ],
    },
    role !== 'writer' ? {
      label: "Audience",
      icon: Send,
      submenu: [
        { label: "Newsletter", href: "/audience/newsletter", icon: Mail },
        { label: "Push Notifications", href: "/audience/push", icon: Bell },
        { label: "Social Sharing", href: "/audience/social", icon: Share2 },
      ],
    } : null,
    canAccessSettings(role) ? {
      label: "Settings",
      icon: Settings,
      submenu: [
        { label: "Members", href: "/team", icon: Users },
        { label: "Customization", href: "/settings/customization", icon: Edit },
        { label: "Ad Inserter", href: "/settings/ad-inserter", icon: Megaphone },
      ],
    } : null,
  ].filter((x) => x != null && (role !== 'writer' || x.label !== 'Sections'));

  const isActive = (href) => {
    if (!href) return false;
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  // Keep the section of the page you are on open (others keep their state).
  const activeSection = menuItems.find((item) => item.submenu?.some((s) => isActive(s.href)))?.label;
  useEffect(() => {
    if (activeSection) setOpenMenus((prev) => (prev[activeSection] ? prev : { ...prev, [activeSection]: true }));
  }, [activeSection]);

  // Get initials from name
  const getInitials = (name) => {
    if (!name) return "AD";
    const parts = name.trim().split(" ");
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const extractLogoValue = (value) => {
    if (!value) return "";
    if (typeof value === "string") return value.trim();
    if (typeof value === "object") {
      const v = value.url || value.src || value.fullUrl || value.path || "";
      return typeof v === "string" ? v.trim() : "";
    }
    return "";
  };

  const normalizeUploadPath = (value) => {
    const raw = String(value || "").trim();
    if (!raw) return "";
    return raw
      .replace(/^\/api\/uploads\//, "/uploads/")
      .replace(/^api\/uploads\//, "/uploads/");
  };

  const theme = isDark
    ? {
        bg: "bg-gray-900",
        border: "border-white/[0.06]",
        text: "text-gray-400",
        textHover: "hover:text-white hover:bg-white/[0.04]",
        activeText: "text-white",
        activeBg: "bg-white/[0.08]",
        hoverBg: "hover:bg-white/[0.04] hover:text-gray-200",
        subBorder: "border-white/[0.08]",
        headerText: "text-white",
        gradientFrom: "from-blue-500",
        gradientTo: "to-blue-600",
        userBg: "from-blue-500 to-blue-600",
        userText: "text-white",
        userSubtext: "text-gray-400",
        toggleBg: "",
        toggleHover: "hover:bg-white/[0.06]",
        toggleIcon: "text-gray-400",
        parentActive: "text-white",
        activeIcon: "text-blue-400",
      }
    : {
        bg: "bg-white",
        border: "border-gray-200/80",
        text: "text-gray-600",
        textHover: "hover:text-gray-900 hover:bg-gray-100/70",
        activeText: "text-blue-700",
        activeBg: "bg-blue-50",
        hoverBg: "hover:bg-gray-100/70 hover:text-gray-900",
        subBorder: "border-gray-200",
        headerText: "text-gray-900",
        gradientFrom: "from-blue-500",
        gradientTo: "to-blue-600",
        userBg: "from-blue-500 to-blue-600",
        userText: "text-gray-900",
        userSubtext: "text-gray-500",
        toggleBg: "",
        toggleHover: "hover:bg-gray-100/70",
        toggleIcon: "text-gray-500",
        parentActive: "text-gray-900",
        activeIcon: "text-blue-600",
      };

  useEffect(() => {
    const BASE = '/api/backend';
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const tenantId = getTenantId();
    if (!token) {
      setTenantBranding({ siteTitle: "", logo: "" });
      return;
    }

    let cancelled = false;
    fetch(`${BASE}/api/layout-config`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "x-tenant-id": tenantId,
      },
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cancelled) return;
        const siteTitle = String(cfg?.branding?.siteTitle || "").trim();
        const logo = extractLogoValue(cfg?.branding?.logo);
        setTenantBranding({ siteTitle, logo });
      })
      .catch(() => {
        if (cancelled) return;
        setTenantBranding({ siteTitle: "", logo: "" });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const displaySiteTitle = tenantBranding.siteTitle || "Dashboard";
  const logoSrc = tenantBranding.logo ? getImageUrl(normalizeUploadPath(tenantBranding.logo)) : "";

  useEffect(() => {
    setLogoError(false);
  }, [logoSrc]);

  return (
    <>
    {isPhone && phoneOpen && (
      <div className="md:hidden fixed inset-0 z-40 bg-black/40" onClick={() => setPhoneOpen(false)} aria-hidden="true" />
    )}
    <aside
      className={`admin-sidebar ${theme.bg} ${theme.text} h-full flex flex-col flex-shrink-0 transition-all duration-300 ease-in-out border-r ${theme.border} ${
        collapsed ? "w-16" : "w-64"
      } max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:w-[min(18rem,85vw)] max-md:shadow-2xl ${
        phoneOpen ? "" : "max-md:-translate-x-full max-md:shadow-none"
      }`}
    >
      {/* Header */}
      <div className={`h-16 flex items-center justify-between px-4 border-b ${theme.border}`}>
        {!collapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center overflow-hidden ring-1 ring-black/5 ${
                logoSrc && !logoError
                  ? (isDark ? "bg-white/10" : "bg-white")
                  : `bg-gradient-to-br ${theme.gradientFrom} ${theme.gradientTo}`
              }`}
            >
              {logoSrc && !logoError ? (
                <img
                  src={logoSrc}
                  alt={displaySiteTitle}
                  className="w-full h-full object-contain p-1"
                  onError={() => setLogoError(true)}
                />
              ) : (
                <span className="text-white text-sm font-bold">{String(displaySiteTitle).slice(0, 1).toUpperCase()}</span>
              )}
            </div>
            <span className={`text-[15px] font-semibold tracking-tight truncate ${theme.headerText}`}>{displaySiteTitle}</span>
          </div>
        )}

        <button
          onClick={() => (isPhone ? setPhoneOpen(false) : setCollapsed(!collapsedState))}
          className={`p-1.5 rounded-md ${theme.toggleIcon} ${theme.toggleHover} transition-colors`}
          aria-label="Toggle sidebar"
        >
          {collapsed ? <Menu size={18} /> : <X size={16} />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-0.5">
        {menuItems.map((item) => {
          const hasSub = Boolean(item.submenu);
          const activeChild = item.submenu?.some((s) => isActive(s.href));
          const isItemActive = isActive(item.href) || activeChild;

          return (
            <div key={item.label}>
              <Link
                href={hasSub ? "#" : item.href}
                onClick={(e) => {
                  if (hasSub) {
                    e.preventDefault();
                    toggleSubmenu(item.label);
                  }
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 max-md:py-3 rounded-lg transition-colors ${
                  isItemActive
                    ? hasSub
                      ? `${theme.parentActive} font-semibold`
                      : `${theme.activeBg} ${theme.activeText} font-semibold`
                    : theme.textHover
                } ${collapsed ? "justify-center" : "justify-between"}`}
              >
                <div className="flex items-center gap-3">
                  <item.icon size={18} strokeWidth={1.75} className={isItemActive ? theme.activeIcon : ""} />
                  {!collapsed && <span className="text-sm">{item.label}</span>}
                </div>

                {!collapsed && hasSub && (
                  <ChevronRight
                    size={14}
                    className={`opacity-60 transition-transform ${openMenus[item.label] ? "rotate-90" : ""}`}
                  />
                )}
              </Link>

              {/* Submenu */}
              {hasSub && openMenus[item.label] && !collapsed && (
                <div className={`mt-0.5 mb-1 ml-[21px] pl-3 border-l ${theme.subBorder} space-y-0.5`}>
                  {item.submenu.map((sub) => (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      className={`w-full flex items-center gap-2.5 px-3 py-1.5 max-md:py-2.5 rounded-md transition-colors ${
                        isActive(sub.href)
                          ? `${theme.activeBg} ${theme.activeText} font-medium`
                          : theme.hoverBg
                      }`}
                    >
                      <sub.icon size={15} strokeWidth={1.75} className={isActive(sub.href) ? "" : "opacity-70"} />
                      <span className="text-[13px]">{sub.label}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Theme Toggle */}
      <div className={`px-3 pb-2 border-t ${theme.border} pt-2`}>
        {isPhone ? <InstallAppButton className={`${theme.toggleHover}`} textClass={theme.toggleIcon} /> : null}
        <button
          onClick={toggleTheme}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${theme.toggleBg} ${theme.toggleHover} ${
            collapsed ? "justify-center" : ""
          }`}
        >
          {isDark ? (
            <>
              <Sun size={18} className={theme.toggleIcon} />
              {!collapsed && <span className={`text-sm ${theme.toggleIcon}`}>Light Mode</span>}
            </>
          ) : (
            <>
              <Moon size={18} className={theme.toggleIcon} />
              {!collapsed && <span className={`text-sm ${theme.toggleIcon}`}>Dark Mode</span>}
            </>
          )}
        </button>
      </div>

      {/* Footer */}
      <div className={`p-3 border-t ${theme.border}`}>
        {!collapsed && (
          <div className="flex items-center gap-3 px-3 py-2">
            <div className={`w-8 h-8 bg-gradient-to-br ${theme.userBg} rounded-full flex items-center justify-center flex-shrink-0 ring-2 ${isDark ? "ring-gray-900" : "ring-white"} shadow-sm`}>
              <span className="text-white text-xs font-semibold">{getInitials(user?.name)}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-medium truncate ${theme.userText}`}>
                {user?.name || 'Admin'}
              </p>
              <p className={`text-xs truncate ${theme.userSubtext}`}>
                {user?.email || 'admin@presstag.com'}
              </p>
            </div>
          </div>
        )}
        <button
          onClick={logout}
          className={`w-full flex items-center gap-3 px-3 py-2 mt-1 rounded-lg ${theme.text} hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors ${
            collapsed ? "justify-center" : ""
          }`}
        >
          <LogOut size={18} strokeWidth={1.75} />
          {!collapsed && <span className="text-sm font-medium">Logout</span>}
        </button>
      </div>
    </aside>
    </>
  );
}
