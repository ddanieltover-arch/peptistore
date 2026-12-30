import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ExternalLink,
  Filter,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import calendarData from '../../data/blogCalendar.json';

interface CalendarEntry {
  week: number;
  day: string;
  publishAt: string;
  topicId: string;
  workingTitle: string;
  slug: string;
  keyword: string;
  contentType: string;
  targetPage: string;
  status: string;
  url: string;
  promotionChecklist?: string[];
  failureReasons?: string[];
}

interface BlogCalendarPayload {
  generatedAt: string;
  siteUrl: string;
  config: {
    enabled: boolean;
    requireApproval: boolean;
    postsPerWeek: number;
    publishDays: string[];
    publishTime: string;
    timezone: string;
  };
  stats: {
    totalTopics: number;
    scheduled12Weeks: number;
    queuedBacklog: number;
    published: number;
    quarantined: number;
    archived: number;
  };
  next12Weeks: CalendarEntry[];
  quarantined?: CalendarEntry[];
  published?: CalendarEntry[];
}

const data = calendarData as unknown as BlogCalendarPayload;

const STATUS_BADGE: Record<string, string> = {
  scheduled: 'bg-blue-100 text-blue-700',
  published: 'bg-green-100 text-green-700',
  quarantined: 'bg-red-100 text-red-700',
  queued: 'bg-gray-100 text-gray-700',
  archived: 'bg-amber-100 text-amber-700',
};

const TYPE_BADGE: Record<string, string> = {
  'buying-guide': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'how-to': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  comparison: 'bg-purple-50 text-purple-700 border-purple-200',
  'faq-deep-dive': 'bg-sky-50 text-sky-700 border-sky-200',
  explainer: 'bg-amber-50 text-amber-700 border-amber-200',
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function AutoBlogDashboardTab() {
  const [selectedWeek, setSelectedWeek] = useState<number | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const weeks = useMemo(() => {
    const set = new Set<number>();
    data.next12Weeks.forEach((item) => set.add(item.week));
    return Array.from(set).sort((a, b) => a - b);
  }, []);

  const contentTypes = useMemo(() => {
    const set = new Set<string>();
    data.next12Weeks.forEach((item) => set.add(item.contentType));
    return Array.from(set).sort();
  }, []);

  const thisWeekPosts = useMemo(
    () => data.next12Weeks.filter((item) => item.week === 1),
    [],
  );

  const filteredCalendar = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.next12Weeks.filter((item) => {
      if (selectedWeek !== 'all' && item.week !== selectedWeek) return false;
      if (typeFilter !== 'all' && item.contentType !== typeFilter) return false;
      if (
        q &&
        !item.workingTitle.toLowerCase().includes(q) &&
        !item.keyword.toLowerCase().includes(q) &&
        !item.slug.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [selectedWeek, typeFilter, search]);

  const quarantined = data.quarantined || [];

  return (
    <motion.div
      key="blog"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-8"
    >
      {/* Status Banner */}
      <div className="bg-gray-900 text-white p-8 rounded-[2rem] shadow-xl flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30">
            <Sparkles className="h-3.5 w-3.5" />
            Auto Blog Engine — {data.config.enabled ? 'Active' : 'Paused (Kill Switch)'}
          </div>
          <h2 className="text-2xl font-black tracking-tight">
            12-Week Autonomous Content Calendar
          </h2>
          <p className="text-sm text-gray-300 max-w-2xl">
            Publishing <strong className="text-white">{data.config.postsPerWeek} posts/week</strong> on{' '}
            <strong className="text-white">{data.config.publishDays.join(', ')}</strong> at{' '}
            <strong className="text-white">{data.config.publishTime} {data.config.timezone}</strong>.
            Auto-publish mode:{' '}
            <strong className="text-white">
              {data.config.requireApproval ? 'Approval Required' : 'Direct Publish with 10 Quality Gates'}
            </strong>
            .
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href="/rss.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-bold transition"
          >
            RSS Feed
            <ExternalLink className="h-4 w-4" />
          </a>
          <Link
            to="/blog"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-bold transition"
          >
            View Live Blog
            <ExternalLink className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: '12-Week Scheduled',
            value: data.stats.scheduled12Weeks,
            sub: `${data.stats.totalTopics} total queued topics`,
            icon: Calendar,
            color: 'text-blue-600',
            bg: 'bg-blue-50',
          },
          {
            label: 'Published',
            value: data.stats.published,
            sub: 'Live on /blog',
            icon: CheckCircle2,
            color: 'text-green-600',
            bg: 'bg-green-50',
          },
          {
            label: 'Backlog Reserve',
            value: data.stats.queuedBacklog,
            sub: 'Ready for future quarters',
            icon: Layers,
            color: 'text-purple-600',
            bg: 'bg-purple-50',
          },
          {
            label: 'Quarantined',
            value: data.stats.quarantined,
            sub: 'Blocked by quality gates',
            icon: AlertTriangle,
            color: data.stats.quarantined > 0 ? 'text-red-600' : 'text-gray-500',
            bg: data.stats.quarantined > 0 ? 'bg-red-50' : 'bg-gray-50',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm relative overflow-hidden"
          >
            <div className={`inline-flex p-2.5 rounded-2xl ${card.bg} ${card.color} mb-3`}>
              <card.icon className="h-5 w-5" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-gray-400">
              {card.label}
            </p>
            <p className="text-3xl font-black text-gray-900 mt-1">{card.value}</p>
            <p className="text-xs text-gray-500 mt-1">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* This Week's 3 Posts + Promotion Checklist */}
      <div className="bg-white p-6 sm:p-8 rounded-[2rem] border border-gray-100 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-lg font-black text-gray-900">Week 1 Upcoming Queue</h3>
            <p className="text-xs text-gray-500">
              Next 3 scheduled posts with grounded product targets and post-publish promotion steps.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full">
            <ShieldCheck className="h-4 w-4" />
            10 Quality Gates Active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {thisWeekPosts.map((post) => (
            <div
              key={post.topicId}
              className="rounded-2xl border border-gray-200 p-5 flex flex-col justify-between gap-4 bg-gray-50/50"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-gray-600">
                    <Clock className="h-3.5 w-3.5 text-blue-600" />
                    {formatDate(post.publishAt)}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      TYPE_BADGE[post.contentType] || 'bg-gray-100 text-gray-700 border-gray-200'
                    }`}
                  >
                    {post.contentType}
                  </span>
                </div>
                <h4 className="font-bold text-gray-900 text-sm leading-snug">
                  {post.workingTitle}
                </h4>
                <div className="text-xs text-gray-500 space-y-1">
                  <p>
                    Keyword: <span className="font-mono text-gray-800">{post.keyword}</span>
                  </p>
                  <p>
                    Target:{' '}
                    <Link
                      to={post.targetPage}
                      className="font-mono text-blue-600 hover:underline"
                    >
                      {post.targetPage}
                    </Link>
                  </p>
                </div>
              </div>

              {post.promotionChecklist && post.promotionChecklist.length > 0 && (
                <div className="pt-3 border-t border-gray-200">
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
                    Promotion Checklist
                  </p>
                  <ul className="space-y-1 text-xs text-gray-600">
                    {post.promotionChecklist.map((step) => (
                      <li key={step} className="flex items-start gap-1.5">
                        <span className="text-blue-500 mt-0.5">•</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Quarantined Posts Alert (if any) */}
      {quarantined.length > 0 && (
        <div className="bg-red-50 border border-red-200 p-6 rounded-[2rem] space-y-4">
          <div className="flex items-center gap-2 text-red-700">
            <AlertTriangle className="h-5 w-5" />
            <h3 className="text-lg font-black">Quarantined Posts ({quarantined.length})</h3>
          </div>
          <div className="space-y-3">
            {quarantined.map((item) => (
              <div
                key={item.topicId}
                className="bg-white p-4 rounded-2xl border border-red-100 space-y-1"
              >
                <p className="font-bold text-sm text-gray-900">{item.workingTitle}</p>
                <p className="text-xs font-mono text-gray-500">{item.slug}</p>
                {item.failureReasons && item.failureReasons.length > 0 && (
                  <ul className="mt-2 list-disc list-inside text-xs text-red-700 space-y-0.5">
                    {item.failureReasons.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full 12-Week Calendar Table */}
      <div className="bg-white rounded-[2rem] border border-gray-100 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h3 className="text-lg font-black text-gray-900">
              Full 12-Week Schedule ({filteredCalendar.length} / {data.next12Weeks.length})
            </h3>
            <p className="text-xs text-gray-500">
              Last planned {formatDate(data.generatedAt)} • Run{' '}
              <code className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-800">npm run blog:plan</code>{' '}
              after updating <code className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-800">seo/keywords.json</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Filter className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title or keyword..."
                className="pl-8 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <select
              value={selectedWeek}
              onChange={(e) =>
                setSelectedWeek(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="px-3 py-2 text-xs font-bold bg-gray-50 border border-gray-200 rounded-xl outline-none"
            >
              <option value="all">All 12 Weeks</option>
              {weeks.map((w) => (
                <option key={w} value={w}>
                  Week {w}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 text-xs font-bold bg-gray-50 border border-gray-200 rounded-xl outline-none"
            >
              <option value="all">All Formats</option>
              {contentTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100 text-[11px] font-black uppercase tracking-widest text-gray-400">
                <th className="py-3.5 px-5">Week / Date</th>
                <th className="py-3.5 px-5">Working Title & Slug</th>
                <th className="py-3.5 px-5">Primary Keyword</th>
                <th className="py-3.5 px-5">Format</th>
                <th className="py-3.5 px-5">Target Page</th>
                <th className="py-3.5 px-5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {filteredCalendar.map((item) => (
                <tr key={item.topicId} className="hover:bg-gray-50/70 transition-colors">
                  <td className="py-3.5 px-5 whitespace-nowrap">
                    <span className="inline-block text-[10px] font-black uppercase tracking-widest text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md mr-2">
                      W{item.week}
                    </span>
                    <span className="text-xs font-medium text-gray-700">
                      {formatDate(item.publishAt)}
                    </span>
                  </td>
                  <td className="py-3.5 px-5">
                    <p className="font-bold text-gray-900 leading-snug">{item.workingTitle}</p>
                    <p className="text-xs font-mono text-gray-400 mt-0.5">{item.url}</p>
                  </td>
                  <td className="py-3.5 px-5">
                    <span className="text-xs font-mono bg-gray-100 text-gray-800 px-2 py-1 rounded-lg">
                      {item.keyword}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 whitespace-nowrap">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                        TYPE_BADGE[item.contentType] || 'bg-gray-100 text-gray-700 border-gray-200'
                      }`}
                    >
                      {item.contentType}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 whitespace-nowrap">
                    <Link
                      to={item.targetPage}
                      className="text-xs font-mono text-blue-600 hover:underline"
                    >
                      {item.targetPage}
                    </Link>
                  </td>
                  <td className="py-3.5 px-5 whitespace-nowrap">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize ${
                        STATUS_BADGE[item.status] || 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CLI & Safety Runbook Footer */}
      <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5 text-xs text-gray-600 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <strong className="text-gray-900">Emergency Kill Switch:</strong> Set{' '}
          <code className="px-1.5 py-0.5 bg-white border border-gray-200 rounded">
            BLOG_AUTOMATION_ENABLED=false
          </code>{' '}
          in GitHub Actions repository variables or set{' '}
          <code className="px-1.5 py-0.5 bg-white border border-gray-200 rounded">
            enabled: false
          </code>{' '}
          in <code className="px-1.5 py-0.5 bg-white border border-gray-200 rounded">seo/blog.config.json</code>.
        </div>
        <div className="font-mono text-[11px] text-gray-500">
          Unpublish: npm run blog:unpublish -- &lt;slug&gt;
        </div>
      </div>
    </motion.div>
  );
}
