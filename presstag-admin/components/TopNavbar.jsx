/// components/TopNavbar.jsx | This component renders the top navigation bar for the PressTag admin dashboard. It includes a search input for filtering content, a "New Post" button with a dropdown menu for creating different types of posts, and adapts its styling based on the current theme (light or dark). The component uses React state to manage the visibility of the dropdown menu and Next.js router for navigation.///
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  FileText,
  Zap,
  Globe,
  Image,
  Video,
  Menu,
} from "lucide-react";
import { openPhoneMenu } from "../lib/useIsPhone";
import { useTheme } from "../app/context/ThemeContext";
import TopSearch from "./TopSearch";

export default function TopNavbar() {
  const router = useRouter();
  const { isDark } = useTheme();
  
  const [showNewPostMenu, setShowNewPostMenu] = useState(false);

  const lightTheme = {
    bg: "bg-white/90 backdrop-blur",
    border: "border-gray-200/80",
    text: "text-gray-700",
    inputBg: "bg-gray-100/70 hover:bg-gray-100 focus:bg-white",
    inputBorder: "border-transparent focus:border-gray-300",
    inputText: "text-gray-900",
    inputPlaceholder: "placeholder-gray-400",
    buttonHover: "hover:bg-gray-100",
    iconColor: "text-gray-400",
    activeIcon: "text-blue-600 bg-blue-50",
    dropdownBg: "bg-white",
    dropdownHover: "hover:bg-gray-50",
    iconTile: "bg-gray-100 text-gray-600",
  };

  const darkTheme = {
    bg: "bg-gray-900/90 backdrop-blur",
    border: "border-white/[0.06]",
    text: "text-gray-200",
    inputBg: "bg-white/[0.05] hover:bg-white/[0.07] focus:bg-white/[0.07]",
    inputBorder: "border-transparent focus:border-white/10",
    inputText: "text-white",
    inputPlaceholder: "placeholder-gray-500",
    buttonHover: "hover:bg-white/[0.06]",
    iconColor: "text-gray-500",
    activeIcon: "text-white bg-white/10",
    dropdownBg: "bg-gray-900",
    dropdownHover: "hover:bg-white/[0.06]",
    iconTile: "bg-white/[0.06] text-gray-300",
  };

  const theme = isDark ? darkTheme : lightTheme;

  const postTypes = [
    { label: "Article", icon: FileText, href: "/posts/article/edit" },
    { label: "Live Blog", icon: Zap, href: "/posts/live-blog/edit" },
    { label: "Web Story", icon: Globe, href: "/posts/web-story/edit" },
    { label: "Photo Gallery", icon: Image, href: "/posts/photo-gallery/edit" },
    { label: "Video", icon: Video, href: "/posts/video/edit" },
  ];

  return (
    <header className={`admin-top-navbar h-16 max-md:h-14 flex-shrink-0 flex justify-between items-center gap-4 max-md:gap-2 ${theme.bg} pl-6 pr-14 max-md:px-3 border-b ${theme.border} transition-colors duration-300`}>
      <button
        type="button"
        onClick={openPhoneMenu}
        className={`md:hidden -ml-1 w-10 h-10 flex items-center justify-center rounded-lg ${theme.text}`}
        aria-label="Open menu"
      >
        <Menu size={22} />
      </button>
      <div className="flex items-center gap-4 flex-1 max-w-xl">
        <TopSearch theme={theme} isDark={isDark} />
      </div>

      <div className="flex items-center gap-3">
        

        <div className="relative">
          <button
            onClick={() => setShowNewPostMenu(!showNewPostMenu)}
            className="flex items-center gap-1.5 h-9 max-md:h-10 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white pl-3 pr-4 max-md:px-3 rounded-lg text-sm font-semibold transition-colors shadow-sm ring-1 ring-inset ring-white/10"
            aria-label="New Post"
          >
            <Plus size={16} strokeWidth={2.5} />
            <span className="max-md:hidden">New Post</span>
          </button>

          {showNewPostMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowNewPostMenu(false)}></div>
              <div className={`absolute right-0 mt-2 w-56 ${theme.dropdownBg} border ${theme.border} rounded-xl shadow-lg z-50 overflow-hidden`}>
                <div className="p-1.5">
                  {postTypes.map((type) => (
                    <button
                      key={type.label}
                      onClick={() => {
                        setShowNewPostMenu(false);
                        router.push(type.href + '/new');
                      }}
                      className={`w-full flex items-center gap-3 px-2.5 py-2 max-md:py-3 rounded-lg ${theme.text} ${theme.dropdownHover} transition-colors`}
                    >
                      <span className={`w-7 h-7 rounded-md flex items-center justify-center ${theme.iconTile}`}>
                        <type.icon size={15} />
                      </span>
                      <span className="text-sm font-medium">{type.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
