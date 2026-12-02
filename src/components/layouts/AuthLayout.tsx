"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import styles from "./AuthLayout.module.css";

type AuthLayoutProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  portal?: "official" | "internal" | "kk";
  illustrationTitle?: string;
  illustrationSubtitle?: string;
  cardClassName?: string;
  showIllustrationLogo?: boolean;
  illustrationLogoSize?: "sm" | "md" | "lg";
  roleBadge?: string;
  highlights?: string[];
  privacyNote?: string;
};

const portalCopy = {
  official: { heading: "Welcome, SK Official", description: "Access your official records and barangay services.", label: "SK Official portal" },
  internal: { heading: "Welcome back", description: "Sign in to your assigned municipal workspace.", label: "Internal operations" },
  kk: { heading: "Welcome, KK Member", description: "Your youth profile and records are ready when you are.", label: "KK Member portal" },
};

export default function AuthLayout({ title, subtitle, children, footer, portal = "internal" }: AuthLayoutProps) {
  const copy = portalCopy[portal];
  return (
    <main className={styles.root} data-portal={portal}>
      <a href="#auth-panel" className={styles.skipLink}>Skip to sign in</a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.identity} aria-label="SKTECH home">
            <span className={styles.sktechLogoFrame}><Image src="/assets/logos/sktech-logo-new.png" alt="SKTECH" width={1545} height={1999} priority className={styles.sktechLogo} /></span>
            <span className={styles.identityDivider} aria-hidden="true" />
            <span className={styles.skLogoFrame}><Image src="/assets/logos/sk-logo-new.png" alt="Sangguniang Kabataan" width={1545} height={2000} className={styles.skLogo} /></span>
            <Image src="/assets/branding/oriental-mindoro-wordmark.png" alt="Oriental Mindoro" width={120} height={48} className={styles.mindoroLogo} />
          </Link>
          <div className={styles.headerActions}><ThemeToggle quiet className="min-h-11 min-w-11 justify-center" /><Link href="/" className={styles.homeLink}>Home</Link></div>
        </div>
      </header>
      <div className={styles.main}>
        <aside className={styles.brandPanel} aria-label={copy.label}>
          <div className={styles.brandCopy}>
            <span className={styles.goldRule} aria-hidden="true" />
            <h2>{copy.heading}</h2>
            <p>{copy.description}</p>
          </div>
          <p className={styles.brandFoot}>SKTECH · Oriental Mindoro</p>
        </aside>
        <div className={styles.formPanel}>
          <section id="auth-panel" tabIndex={-1} className={styles.formSection} aria-labelledby="auth-title">
            <h1 id="auth-title">{title}</h1>
            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
            <div className={styles.formContent}>{children}</div>
            {footer ? <div className={styles.portalFooter}>{footer}</div> : null}
          </section>
        </div>
      </div>
      <footer className={styles.siteFooter}>
        <span>SKTECH is a capstone prototype. Not a government-issued system.</span>
        <span>Use only your assigned account. For access support, contact your SKTECH administrator.</span>
      </footer>
    </main>
  );
}
