import type { ReactNode } from "react";
import Link from "next/link";
import { LandingFooter, LandingHeader } from "./landing-chrome";
import { COMPANY } from "@/lib/site-schema";
import "@/app/landing.css";
import "@/app/landing-v2.css";
import "@/app/legal.css";

export type LegalSection = { id: string; title: string; content: ReactNode };

export function LegalContact() {
  return (
    <dl className="legal-contact">
      <div><dt>Service</dt><dd>Foundly</dd></div>
      <div><dt>Legal operator</dt><dd>Foundly</dd></div>
      <div><dt>MSME (Udyam) registration</dt><dd>{COMPANY.msme.udyam}, {COMPANY.msme.category}, Ministry of MSME, Government of India</dd></div>
      <div><dt>Business address</dt><dd>801, C Wing, Phase 2, Shubhshree Residency, Near Akurdi Chowk, Pune, Maharashtra, India.</dd></div>
      <div><dt>Support and refund requests</dt><dd><a href="mailto:support@foundly.co.in">support@foundly.co.in</a></dd></div>
      <div><dt>Privacy requests</dt><dd><a href="mailto:privacy@foundly.co.in">privacy@foundly.co.in</a></dd></div>
      <div><dt>Grievance contact</dt><dd>Grievance Officer, Foundly — <a href="mailto:privacy@foundly.co.in">privacy@foundly.co.in</a>, at the business address above.</dd></div>
    </dl>
  );
}

/** `updated` is the ISO date of the page's last material change. */
export function LegalPage({ title, intro, sections, updated = "2026-10-30" }: { title: string; intro: string; sections: LegalSection[]; updated?: string }) {
  const updatedLabel = new Date(`${updated}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="foundly-landing">
      <LandingHeader />
      <main id="main" className="landing-main legal-main">
        <header className="legal-hero">
          <p className="landing-eyebrow">FOUNDLY / LEGAL</p>
          <h1>{title}</h1>
          <p className="legal-intro">{intro}</p>
          <p className="legal-date">Last updated <time dateTime={updated}>{updatedLabel}</time></p>
        </header>
        <div className="legal-layout">
          <aside className="legal-sidebar">
            <nav aria-label="On this page">
              <h2>On this page</h2>
              <ol>{sections.map(section => <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>)}</ol>
            </nav>
            <nav className="legal-related" aria-label="Legal pages"><Link href="/terms">Terms &amp; Conditions</Link><Link href="/privacy">Privacy Policy</Link><Link href="/pricing">View pricing</Link></nav>
          </aside>
          <article className="legal-article" aria-label={title}>
            {sections.map((section, index) => (
              <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`}>
                <h2 id={`${section.id}-title`}><span>{String(index + 1).padStart(2, "0")}</span>{section.title}</h2>
                {section.content}
              </section>
            ))}
          </article>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
