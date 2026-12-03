import { useState } from 'react';
import { ExternalLink, FolderOpen, Layers } from 'lucide-react';
import {
  Subject,
  type IntegrationResource,
  type StudentResource,
} from '../../types/teaching';
import { sanitizeHttpUrl } from '../../lib/firestoreService';
import { CARD_CLASS, FILTER_INPUT_CLASS, getSubjectBadgeClass } from '../../lib/uiTokens';

interface LearnerResourcesViewProps {
  resources: StudentResource[];
  integrationResources: IntegrationResource[];
}

export function LearnerResourcesView({
  resources,
  integrationResources,
}: LearnerResourcesViewProps) {
  const [subjectFilter, setSubjectFilter] = useState<'all' | Subject>('all');

  const filteredResources = resources.filter((r) =>
    subjectFilter === 'all' ? true : r.subject === subjectFilter
  );
  const filteredExternal = integrationResources.filter((r) =>
    subjectFilter === 'all' ? true : r.subject === subjectFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Learning Resources
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            Worksheets, study guides, practice links, and interactive whiteboards shared for your
            classes.
          </p>
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value as 'all' | Subject)}
          aria-label="Filter resources by subject"
          className={`${FILTER_INPUT_CLASS} w-auto`}
        >
          <option value="all">All Subjects</option>
          <option value={Subject.MATHEMATICS}>Mathematics</option>
          <option value={Subject.TECHNOLOGY}>Technology</option>
        </select>
      </div>

      {/* Worksheets & Guides */}
      <div className={`${CARD_CLASS} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Worksheets, Guides &amp; Links
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {filteredResources.length}
          </span>
        </div>

        {filteredResources.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No learning worksheets or guides shared yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredResources.map((res) => {
              const safeUrl = sanitizeHttpUrl(res.url);
              return (
                <div
                  key={res.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {res.title}
                      </p>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getSubjectBadgeClass(
                          res.subject
                        )}`}
                      >
                        {res.subject}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 capitalize mt-0.5">
                      {res.resourceType}
                    </p>
                    {res.notes && (
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                        {res.notes}
                      </p>
                    )}
                  </div>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 rounded-lg transition-colors shrink-0 self-start sm:self-center"
                    >
                      Open Resource
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Connected Boards & Documents */}
      <div className={`${CARD_CLASS} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Interactive Boards &amp; Class Materials
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {filteredExternal.length}
          </span>
        </div>

        {filteredExternal.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No interactive boards or external documents attached yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredExternal.map((item) => {
              const safeUrl = sanitizeHttpUrl(item.externalUrl);
              return (
                <div
                  key={item.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </p>
                      {item.subject && (
                        <span
                          className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getSubjectBadgeClass(
                            item.subject
                          )}`}
                        >
                          {item.subject}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 capitalize mt-0.5">
                      {item.providerId} · {item.resourceKind} · {item.studentName}
                    </p>
                    {item.snapshotSummary && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                        {item.snapshotSummary}
                      </p>
                    )}
                  </div>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 rounded-lg transition-colors shrink-0 self-start sm:self-center"
                    >
                      Open {item.providerId}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
