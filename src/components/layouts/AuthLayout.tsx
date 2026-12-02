"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { House, LockKeyhole } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import styles from "./AuthLayout.module.css";

type AuthLayoutProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  illustrationTitle?: string;
  illustrationSubtitle?: string;
  cardClassName?: string;
  showIllustrationLogo?: boolean;
  illustrationLogoSize?: "sm" | "md" | "lg";
  portal?: "official" | "internal" | "kk";
  roleBadge?: string;
  highlights?: string[];
  privacyNote?: string;
};

export default function AuthLayout({ title, subtitle, children, footer, cardClassName = "max-w-[460px]", portal = "internal", roleBadge = "Secure access" }: AuthLayoutProps) {
  return (
    <main className={styles.root} data-portal={portal}>
      <a href="#auth-panel" className={styles.skipLink}>Skip to form</a>
      <div className={styles.shell}>
        <aside className={styles.brandPanel} aria-label="SKTECH Oriental Mindoro">
          <Link href="/" className={styles.brand} aria-label="SKTECH home">
            <span className={styles.brandName}>SK<span>TECH</span></span>
            <span className={styles.brandLocation}>ORIENTAL MINDORO</span>
          </Link>
          <div className={styles.wordmark}><Image src="/assets/branding/oriental-mindoro-wordmark.png" alt="Oriental Mindoro" width={900} height={327} priority /></div>
          <div className={styles.brandDescription}>
            <p>SKTECH</p>
            <h2>Secure access to youth governance services</h2>
            <span>Select the portal assigned to your account and sign in with your registered credentials.</span>
          </div>
          <p className={styles.disclaimer}>SKTECH is a capstone prototype. Not a government-issued system.</p>
        </aside>
        <div className={styles.formPanel}>
          <header className={styles.formHeader}><span>SECURE PORTAL ACCESS</span><div className={styles.headerActions}><ThemeToggle quiet /><Link href="/" className={styles.homeLink}><House size={16} aria-hidden="true" /> Home</Link></div></header>
          <div className={styles.formColumn}>
            <section id="auth-panel" tabIndex={-1} className={`${styles.card} ${cardClassName}`} aria-labelledby="auth-title">
              <div className={styles.cardIcon}><LockKeyhole size={18} aria-hidden="true" /></div>
              <p className={styles.cardEyebrow}>{roleBadge}</p>
              <h1 id="auth-title">{title}</h1>
              {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
              <div className={styles.formContent}>{children}</div>
              {footer ? <div className={styles.footer}>{footer}</div> : null}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
