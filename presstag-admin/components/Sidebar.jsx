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

const {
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
  const [collapsed, setCollapsed] = useState(false);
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
        { label: "Configuration", href: "/settings/configuration", icon: Megaphone },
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
        bg: "bg-blue-950",
        border: "border-blue-900/50",
        text: "text-blue-300/70",
        textHover: "hover:text-blue-100",
        activeText: "text-white",
        activeBg: "bg-blue-900/50",
        hoverBg: "hover:bg-blue-900/30",
        subBorder: "border-blue-800/50",
        headerText: "text-white",
        gradientFrom: "from-blue-400",
        gradientTo: "to-cyan-400",
        userBg: "from-cyan-500 to-blue-500",
        userText: "text-white",
        userSubtext: "text-blue-300/70",
        toggleBg: "bg-blue-900/50",
        toggleHover: "hover:bg-blue-800/50",
        toggleIcon: "text-blue-300",
      }
    : {
        bg: "bg-white",
        border: "border-gray-200",
        text: "text-gray-600",
        textHover: "hover:text-gray-900",
        activeText: "text-blue-600",
        activeBg: "bg-blue-50",
        hoverBg: "hover:bg-gray-50",
        subBorder: "border-gray-200",
        headerText: "text-gray-900",
        gradientFrom: "from-blue-500",
        gradientTo: "to-blue-600",
        userBg: "from-blue-500 to-blue-600",
        userText: "text-gray-900",
        userSubtext: "text-gray-500",
        toggleBg: "bg-gray-100",
        toggleHover: "hover:bg-gray-200",
        toggleIcon: "text-gray-600",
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
    <aside
      className={`${theme.bg} ${theme.text} h-full flex flex-col transition-all duration-300 ease-in-out border-r ${theme.border} ${
        collapsed ? "w-16" : "w-64"
      }`}
    >
      {/* Header */}
      <div className={`h-16 flex items-center justify-between px-4 border-b ${theme.border}`}>
        {!collapsed && (
          <div className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden ${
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
            <span className={`text-sm font-semibold ${theme.headerText}`}>{displaySiteTitle}</span>
          </div>
        )}

        <button
          onClick={() => setCollapsed(!collapsed)}
          className={`p-1.5 rounded-lg ${theme.toggleHover}`}
          aria-label="Toggle sidebar"
        >
          {collapsed ? <Menu size={18} /> : <X size={18} />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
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
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all ${
                  isItemActive ? theme.activeText : theme.textHover
                } ${collapsed ? "justify-center" : "justify-between"}`}
              >
                <div className="flex items-center gap-3">
                  <item.icon size={18} />
                  {!collapsed && <span className="text-sm font-medium">{item.label}</span>}
                </div>

                {!collapsed && hasSub && (
                  <ChevronRight
                    size={14}
                    className={`transition-transform ${openMenus[item.label] ? "rotate-90" : ""}`}
                  />
                )}
              </Link>

              {/* Submenu */}
              {hasSub && openMenus[item.label] && !collapsed && (
                <div className={`mt-1 ml-3 pl-3 border-l ${theme.subBorder} space-y-0.5`}>
                  {item.submenu.map((sub) => (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg transition-all ${
                        isActive(sub.href)
                          ? `${theme.activeBg} ${theme.activeText}`
                          : theme.hoverBg
                      }`}
                    >
                      <sub.icon size={16} />
                      <span className="text-sm">{sub.label}</span>

                      {isActive(sub.href) && (
                        <div
                          className={`w-1 h-1 ${
                            isDark ? "bg-white" : "bg-blue-600"
                          } rounded-full ml-auto`}
                        />
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Theme Toggle */}
      <div className={`px-3 pb-3 border-t ${theme.border} pt-3`}>
        <button
          onClick={toggleTheme}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg ${theme.toggleBg} ${theme.toggleHover} ${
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
          <div className={`flex items-center gap-3 px-3 py-2 rounded-lg ${theme.hoverBg}`}>
            <div className={`w-8 h-8 bg-gradient-to-br ${theme.userBg} rounded-full flex items-center justify-center flex-shrink-0`}>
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
          className={`w-full flex items-center gap-3 px-3 py-2 mt-1 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-all ${
            collapsed ? "justify-center" : ""
          }`}
        >
          <LogOut size={18} />
          {!collapsed && <span className="text-sm font-medium">Logout</span>}
        </button>
      </div>
    </aside>
  );
}
