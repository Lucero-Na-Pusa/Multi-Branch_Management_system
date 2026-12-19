import type { ReactNode } from "react";

export type NavItem = { label: string; href: string; icon?: ReactNode };
type Navigation = { items: NavItem[]; active: string; label: string };
export function NavigationLinks({ items, active, label }: Navigation) {
  return (
    <nav aria-label={label}>
      {items.map((item) => (
        <a
          key={item.href}
          href={item.href}
          aria-current={active === item.href ? "page" : undefined}
        >
          {item.icon}
          {item.label}
        </a>
      ))}
    </nav>
  );
}
export function Navbar({
  brand,
  tools,
  ...nav
}: Navigation & { brand: ReactNode; tools?: ReactNode }) {
  return (
    <header className="navbar">
      <div className="wrap">
        {brand}
        <NavigationLinks {...nav} />
        <div className="tools">{tools}</div>
      </div>
    </header>
  );
}
export function Sidebar(nav: Navigation) {
  return (
    <aside className="sidebar">
      <NavigationLinks {...nav} />
    </aside>
  );
}
export function DashboardLayout({
  header,
  sidebar,
  children,
}: {
  header?: ReactNode;
  sidebar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      {header}
      <main className={sidebar ? "wrap with-sidebar" : "wrap"}>
        {sidebar}
        <div className="content">{children}</div>
      </main>
    </>
  );
}
