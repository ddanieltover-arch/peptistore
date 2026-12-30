import React from 'react';
import { useLocation } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import questionPlanData from '../../data/questionPlan.json';
import { normalizePath } from '../../lib/seo';

export type QuestionFaqItem = {
  q: string;
  a: string;
};

export type PageQuestionSet = {
  heading: string;
  items: QuestionFaqItem[];
};

const planPages = (questionPlanData as { pages?: Record<string, PageQuestionSet> }).pages || {};

export function getQuestionPlanForPath(pathname: string): PageQuestionSet | null {
  const key = normalizePath(pathname);
  return planPages[key] ?? null;
}

type QuestionFaqSectionProps = {
  heading?: string;
  items?: QuestionFaqItem[];
  className?: string;
  /** When true (Layout auto-mount), skips /faq and /product/* which render their own FAQ sections. */
  skipDedicatedPages?: boolean;
};

export function QuestionFaqSection({
  heading,
  items,
  className = '',
  skipDedicatedPages = false,
}: QuestionFaqSectionProps) {
  const location = useLocation();
  const normalized = normalizePath(location.pathname);

  const resolved = React.useMemo(() => {
    if (items && items.length > 0) {
      return { heading: heading || 'Frequently Asked Questions', items };
    }
    if (skipDedicatedPages && (normalized === '/faq' || normalized.startsWith('/product/'))) {
      return null;
    }
    return getQuestionPlanForPath(normalized);
  }, [heading, items, normalized, skipDedicatedPages]);

  if (!resolved || resolved.items.length === 0) return null;

  return (
    <section
      data-qa-auto="1"
      aria-label={resolved.heading}
      className={`bg-gray-50 border-t border-gray-100 py-14 ${className}`}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-1 w-8 bg-blue-600 rounded-full" />
            <span className="text-xs font-black text-blue-600 uppercase tracking-widest">
              Questions &amp; Verified Answers
            </span>
          </div>
          <h2 className="text-2xl md:text-3xl font-black text-gray-900 m-0">{resolved.heading}</h2>
        </div>

        <div className="space-y-3">
          {resolved.items.map((item, idx) => (
            <details
              key={item.q}
              open={idx === 0}
              className="group rounded-2xl border border-gray-200 bg-white open:border-blue-200 open:bg-blue-50/20 transition-colors"
            >
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 p-5 text-left text-sm md:text-base font-bold text-gray-900 leading-snug focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-2xl">
                <span>{item.q}</span>
                <ChevronDown
                  className="h-5 w-5 text-gray-400 shrink-0 transition-transform duration-200 group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <div className="px-5 pb-5 text-sm text-gray-600 leading-relaxed font-medium">
                {item.a}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
