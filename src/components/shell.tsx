import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

type Tab = "deck" | "messages" | "profile";

export function AppShell({ active, children }: { active: Tab; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg text-fg md:grid md:grid-cols-[88px_minmax(0,1fr)]">
      <aside className="hidden border-r border-line bg-surface md:flex md:flex-col md:items-center md:gap-2 md:py-4">
        <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-control bg-accent text-sm font-semibold text-on-accent">
          Р
        </div>
        <NavIcon to="/" label="Анкеты" active={active === "deck"}>
          <StackIcon />
        </NavIcon>
        <NavIcon to="/messages" label="Сообщения" active={active === "messages"}>
          <ChatIcon />
        </NavIcon>
        <NavIcon to="/profile" label="Профиль" active={active === "profile"}>
          <UserIcon />
        </NavIcon>
      </aside>
      <div className="pb-20 md:pb-0">{children}</div>
      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-surface md:hidden">
        <TabLink to="/" label="Анкеты" active={active === "deck"}>
          <StackIcon />
        </TabLink>
        <TabLink to="/messages" label="Сообщения" active={active === "messages"}>
          <ChatIcon />
        </TabLink>
        <TabLink to="/profile" label="Профиль" active={active === "profile"}>
          <UserIcon />
        </TabLink>
      </nav>
    </div>
  );
}

function NavIcon({
  to,
  label,
  active,
  children,
}: {
  to: "/" | "/messages" | "/profile";
  label: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={`flex h-11 w-11 items-center justify-center rounded-control ${active ? "text-fg" : "text-muted"}`}
    >
      <span className="sr-only">{label}</span>
      {children}
    </Link>
  );
}

function TabLink({
  to,
  label,
  active,
  children,
}: {
  to: "/" | "/messages" | "/profile";
  label: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${active ? "text-fg" : "text-muted"}`}
    >
      {children}
      {label}
    </Link>
  );
}

function StackIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M12 3 3 8l9 5 9-5-9-5Z" />
      <path d="m3 12 9 5 9-5" />
      <path d="m3 16 9 5 9-5" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M6 18 3 21V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6Z" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 19.2a7 7 0 0 1 14 0" />
    </svg>
  );
}
