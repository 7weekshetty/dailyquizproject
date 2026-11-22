"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3, Bell, BookOpen, CalendarDays, CheckSquare, ClipboardList, FolderTree, History, LayoutDashboard,
  ListChecks, LogOut, Menu, ScrollText, ShieldCheck, Trophy, User, Users, X, type LucideIcon,
} from "lucide-react";

type Item = { href: string; label: string; icon: LucideIcon };

const LEARNER: Item[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/daily-quiz", label: "Daily Quiz", icon: ClipboardList },
  { href: "/leaderboards", label: "Leaderboards", icon: Trophy },
  { href: "/quiz-history", label: "History", icon: History },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/profile", label: "Profile", icon: User },
];

const ADMIN: Item[] = [
  { href: "/admin/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/quizzes", label: "Quiz Studio", icon: ListChecks },
  { href: "/admin/questions", label: "Question Bank", icon: BookOpen },
  { href: "/admin/verification", label: "Verification", icon: CheckSquare },
  { href: "/admin/categories", label: "Categories", icon: FolderTree },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/attempts", label: "Attempts", icon: ClipboardList },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/audit-logs", label: "Audit logs", icon: ScrollText },
];

export function AppShell({ children, isAdmin, displayName }: { children: React.ReactNode; isAdmin: boolean; displayName: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const inAdmin = pathname.startsWith("/admin");

  const renderItems = (items: Item[]) =>
    items.map(({ href, label, icon: Icon }) => {
      const active = pathname === href || pathname.startsWith(`${href}/`);
      return (
        <li key={href}>
          <Link href={href} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}>
            <Icon size={18} aria-hidden="true" /> {label}
          </Link>
        </li>
      );
    });

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link href="/dashboard" className="brand"><strong>DailyQuiz</strong><span>by fundabuoy</span></Link>
        <button className="secondary-button menu-toggle" aria-expanded={open} aria-controls="sidebar" onClick={() => setOpen((v) => !v)}>
          {open ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          <span className="sr-only">{open ? "Close" : "Open"} menu</span>
        </button>
      </header>
      <aside id="sidebar" className="sidebar" data-open={open}>
        <Link href="/dashboard" className="brand"><strong>DailyQuiz</strong><span>by fundabuoy</span></Link>
        <nav aria-label={inAdmin ? "Administration" : "Main"}>
          <ul className="nav">{renderItems(inAdmin ? ADMIN : LEARNER)}</ul>
          {isAdmin && (
            <ul className="nav" style={{ marginTop: 16 }}>
              {inAdmin ? (
                <li><Link href="/dashboard"><LayoutDashboard size={18} aria-hidden="true" /> Learner view</Link></li>
              ) : (
                <li><Link href="/admin/dashboard"><ShieldCheck size={18} aria-hidden="true" /> Admin</Link></li>
              )}
            </ul>
          )}
        </nav>
        <div className="user-chip">
          <div className="who">
            <span className="avatar" aria-hidden="true">{displayName.trim().charAt(0).toUpperCase() || "?"}</span>
            <div style={{ minWidth: 0 }}><div className="name">{displayName}</div><div className="role">{isAdmin ? "Administrator" : "Learner"}</div></div>
          </div>
          <form action="/auth/signout" method="post">
            <button className="secondary-button" type="submit"><LogOut size={16} aria-hidden="true" /> Sign out</button>
          </form>
        </div>
      </aside>
      <main id="main" className="main-content">{children}</main>
    </div>
  );
}
