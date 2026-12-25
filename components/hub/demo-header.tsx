"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Search } from "lucide-react";

import { ServiceStatus } from "./service-status";

import { siteConfig } from "@/config/site";
import "@/styles/demos/demo-header.css";

// WebsiteButton markup follows the Help Center's shared website button.
function WebsiteButton({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      className="ln-btn ln-btn--primary ln-btn--sm demo-header-cta"
      href={href}
    >
      {children}
      <svg aria-hidden="true" className="ln-arr" viewBox="0 0 16 10">
        <path className="ln-arr-shaft" d="M2 5h11" />
        <path className="ln-arr-head" d="M6 1l4 4-4 4" />
      </svg>
    </a>
  );
}

const links = [
  { label: "Product demos", href: "#product-demos" },
  { label: "Industry demos", href: "#demos" },
];

export function DemoHeader({ home = false }: { home?: boolean }) {
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function focusSearch() {
      if (window.location.hash === "#demo-search") {
        const search = document.querySelector<HTMLInputElement>(
          'input[aria-label="Search demos"]',
        );

        search?.focus();
        search?.scrollIntoView({ block: "center" });
      }
    }

    focusSearch();
    window.addEventListener("hashchange", focusSearch);

    return () => window.removeEventListener("hashchange", focusSearch);
  }, [pathname]);

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (menu.current?.open && !menu.current.contains(event.target as Node))
        menu.current.open = false;
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && menu.current?.open) {
        menu.current.open = false;
        menu.current.querySelector("summary")?.focus();
      }
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  function closeMenu() {
    if (menu.current) menu.current.open = false;
  }

  return (
    <header className="demo-header">
      <div className="demo-header-inner">
        <div className="demo-header-left">
          <Link
            aria-label="Didit Demo Center home"
            className="demo-header-brand"
            href="/"
          >
            <img
              alt="Didit"
              height={24}
              src="/demos/didit-logo.svg"
              width={66}
            />
            <span aria-hidden className="demo-header-divider" />
            <span className="demo-header-sub">Demo Center</span>
          </Link>
          <nav aria-label="Primary" className="demo-header-nav">
            {links.map((link) => (
              <a
                key={link.href}
                className="demo-header-link"
                href={home ? link.href : `/${link.href}`}
              >
                {link.label}
              </a>
            ))}
            <a
              className="demo-header-link"
              href={siteConfig.links.docs}
              rel="noopener noreferrer"
              target="_blank"
            >
              Developers
            </a>
            <a
              className="demo-header-link"
              href={siteConfig.links.website + "/pricing/"}
            >
              Pricing
            </a>
            <ServiceStatus />
          </nav>
        </div>
        <div className="demo-header-right">
          <Link
            aria-label="Search demos"
            className="demo-header-icon"
            href="/#demo-search"
            onClick={(event) => {
              if (home) {
                event.preventDefault();
                const search = document.querySelector<HTMLInputElement>(
                  'input[aria-label="Search demos"]',
                );

                search?.focus();
                search?.scrollIntoView({ block: "center" });
              }
            }}
          >
            <Search aria-hidden size={18} strokeWidth={1.75} />
          </Link>
          <a className="demo-header-signin" href={siteConfig.links.console}>
            Sign in
          </a>
          <WebsiteButton href={siteConfig.links.website + "/get-a-demo/"}>
            Talk to us
          </WebsiteButton>
          <details ref={menu} className="demo-header-menu">
            <summary
              aria-label="Open navigation menu"
              className="demo-header-icon"
            >
              <Menu aria-hidden size={20} strokeWidth={1.75} />
            </summary>
            <nav
              aria-label="Mobile navigation"
              className="demo-header-menu-panel"
            >
              {links.map((link) => (
                <a
                  key={link.href}
                  href={home ? link.href : `/${link.href}`}
                  onClick={closeMenu}
                >
                  {link.label}
                </a>
              ))}
              <Link href="/#integrate" onClick={closeMenu}>
                Build your flow
              </Link>
              <a href={siteConfig.links.docs} onClick={closeMenu}>
                Developers
              </a>
              <a
                href={siteConfig.links.website + "/pricing/"}
                onClick={closeMenu}
              >
                Pricing
              </a>
              <a href="https://status.didit.me" onClick={closeMenu}>
                Status
              </a>
              <a
                href={siteConfig.links.website + "/get-a-demo/"}
                onClick={closeMenu}
              >
                Talk to us
              </a>
              <a href={siteConfig.links.console} onClick={closeMenu}>
                Sign in
              </a>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
