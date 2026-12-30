import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import quickAnswersData from '../../data/quickAnswers.json';
import { getSeoForPath, normalizePath } from '../../lib/seo';

export type QuickAnswerRecord = {
  question: string;
  answer: string;
  linkTo: string;
  linkAnchor: string;
};

const pagesMap = (quickAnswersData as { pages?: Record<string, QuickAnswerRecord> }).pages || {};

export function getQuickAnswerForPath(pathname: string): QuickAnswerRecord | null {
  const key = normalizePath(pathname);
  return pagesMap[key] ?? null;
}

function renderAnswerWithLink(answer: string, linkTo?: string, linkAnchor?: string): React.ReactNode {
  if (!linkTo || !linkAnchor) return answer;
  const idx = answer.toLowerCase().indexOf(linkAnchor.toLowerCase());
  if (idx === -1) return answer;
  const before = answer.slice(0, idx);
  const matched = answer.slice(idx, idx + linkAnchor.length);
  const after = answer.slice(idx + linkAnchor.length);
  return (
    <>
      {before}
      <Link
        to={linkTo}
        className="text-blue-700 font-semibold underline decoration-blue-300 underline-offset-4 hover:text-blue-900"
      >
        {matched}
      </Link>
      {after}
    </>
  );
}

type GeoAnswerCapsuleProps = {
  answer?: string;
  question?: string;
  className?: string;
};

export function GeoAnswerCapsule({ answer, question, className = '' }: GeoAnswerCapsuleProps) {
  const location = useLocation();
  const normalized = normalizePath(location.pathname);
  const planned = getQuickAnswerForPath(normalized);

  // Never render on excluded legal/utility pages unless explicitly passed
  if (!planned && !answer) {
    const route = getSeoForPath(normalized);
    if (!route.index || normalized === '/terms' || normalized === '/privacy') return null;
  }

  const finalQuestion = question || planned?.question || null;
  const finalAnswer = planned?.answer || answer || getSeoForPath(normalized).answer;

  if (!finalAnswer) return null;

  const headingId = `qa-${normalized.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home'}`;

  return (
    <section
      id="answer"
      data-quick-answer="1"
      aria-labelledby={finalQuestion ? headingId : undefined}
      aria-label={finalQuestion ? undefined : 'Quick Answer'}
      className={`quick-answer mb-8 rounded-2xl border border-blue-100 border-l-4 border-l-blue-600 bg-blue-50/60 p-6 text-slate-900 shadow-sm ${className}`}
    >
      {finalQuestion ? (
        <h2 id={headingId} className="text-base md:text-lg font-extrabold text-slate-950 mb-2 m-0 leading-snug">
          Quick answer: {finalQuestion}
        </h2>
      ) : null}
      <p className="m-0 text-[15px] md:text-base leading-relaxed text-slate-700">
        {!finalQuestion ? <strong className="text-slate-950">Quick answer: </strong> : null}
        {planned
          ? renderAnswerWithLink(finalAnswer, planned.linkTo, planned.linkAnchor)
          : finalAnswer}
      </p>
    </section>
  );
}
