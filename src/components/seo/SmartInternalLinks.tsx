import React from 'react';
import { useLocation } from 'react-router-dom';
import { ExternalLink, ChevronRight } from 'lucide-react';
import linkPlanData from '../../data/linkPlan.json';
import { normalizePath } from '../../lib/seo';
import { SmartLink } from './SmartLink';

type LinkEntry = { to: string; anchor: string };
type BreadcrumbEntry = { to: string; label: string };
type PageLinks = {
  breadcrumbs: BreadcrumbEntry[];
  contextual: LinkEntry[];
  related: LinkEntry[];
  outbound: LinkEntry[];
};

const planPages = (linkPlanData as { pages?: Record<string, PageLinks> }).pages || {};

export function getRelatedLinks(pathname: string): PageLinks | null {
  const key = normalizePath(pathname);
  return planPages[key] ?? null;
}

export function SmartInternalLinks() {
  const location = useLocation();
  const pageLinks = React.useMemo(() => getRelatedLinks(location.pathname), [location.pathname]);

  if (!pageLinks) return null;

  return (
    <section
      data-autolink="1"
      aria-label="Related research links and references"
      className="bg-white border-t border-gray-100 py-12"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {pageLinks.breadcrumbs.length > 1 ? (
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-gray-500">
            {pageLinks.breadcrumbs.map((crumb, idx) => {
              const isLast = idx === pageLinks.breadcrumbs.length - 1;
              return (
                <React.Fragment key={crumb.to}>
                  {idx > 0 ? <ChevronRight className="h-3.5 w-3.5 text-gray-400" aria-hidden /> : null}
                  {isLast ? (
                    <span className="text-gray-800 font-semibold" aria-current="page">
                      {crumb.label}
                    </span>
                  ) : (
                    <SmartLink to={crumb.to} className="text-xs font-semibold">
                      {crumb.label}
                    </SmartLink>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 mb-3">
              Explore Research Topics
            </h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              Continue exploring our UK laboratory catalogue via{' '}
              {pageLinks.contextual.map((item, idx) => (
                <React.Fragment key={item.to}>
                  {idx > 0 ? (idx === pageLinks.contextual.length - 1 ? ', and ' : ', ') : null}
                  <SmartLink to={item.to} className="font-semibold">
                    {item.anchor}
                  </SmartLink>
                </React.Fragment>
              ))}
              .
            </p>
          </div>

          <div className="lg:col-span-4">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 mb-3">
              Related Pages
            </h2>
            <ul className="space-y-2 text-sm">
              {pageLinks.related.map((item) => (
                <li key={item.to}>
                  <SmartLink to={item.to} className="font-medium">
                    {item.anchor}
                  </SmartLink>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 mb-3">
              Scientific &amp; Regulatory References
            </h2>
            <ul className="space-y-2 text-sm">
              {pageLinks.outbound.map((item) => (
                <li key={item.to}>
                  <SmartLink to={item.to} external className="inline-flex items-center gap-1.5 font-medium">
                    <span>{item.anchor}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
                  </SmartLink>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
