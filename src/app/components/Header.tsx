"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const hiddenNavRoutes = ["/", "/login", "/register"];

export const Header = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const showNav = user ? true : !hiddenNavRoutes.includes(pathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const homeHref = user ? "/dashboard" : "/";
  const navLinkClass = (path: string) => {
    const isActive = pathname === path || pathname.startsWith(`${path}/`);
    const base = "rounded-lg px-3 py-2 font-medium transition-colors";
    return `${base} ${isActive ? "text-blue-600" : "text-gray-700 hover:text-blue-600"}`;
  };
  const avatarUrl = user?.photoURL || "";
  const avatarFallback = user?.displayName?.[0]?.toUpperCase() || "U";

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleClickAway = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("click", handleClickAway);
    return () => document.removeEventListener("click", handleClickAway);
  }, []);

  return (
    <nav className="sticky top-0 z-30 w-full border-b border-gray-200 bg-white backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Link href={homeHref} className="flex items-center gap-2 text-blue-600 hover:text-blue-700 transition-colors">
          <span className="font-bold text-gray-900">SecureXam</span>
        </Link>
        {showNav && (
          <div className="flex items-center gap-3 text-sm text-gray-700">
            <Link href="/upload" className={navLinkClass("/upload")}>
              Upload
            </Link>
            <Link href="/files" className={navLinkClass("/files")}>
              My Exams
            </Link>
            {user ? (
              <div className="relative ml-2" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((open) => !open)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-gray-100 hover:border-blue-200 hover:shadow-sm transition"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={user.displayName || "User avatar"} className="h-8 w-8 rounded-full object-cover" />
                  ) : (
                    <span className="text-sm font-semibold text-gray-700">{avatarFallback}</span>
                  )}
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-44 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg">
                    <Link
                      href="/settings"
                      className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      onClick={() => setMenuOpen(false)}
                    >
                      Settings
                    </Link>
                    <button
                      onClick={async () => {
                        setMenuOpen(false);
                        await logout();
                        router.push("/");
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-gray-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Log Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link href="/login" className="rounded-lg px-3 py-2 text-gray-700 hover:text-blue-600 transition-colors">
                Login
              </Link>
            )}
          </div>
        )}
      </div>
    </nav>
  );
};
