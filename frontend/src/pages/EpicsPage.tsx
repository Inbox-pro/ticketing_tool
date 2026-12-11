import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { epicsApi } from '../services/api';
import { Epic, Issue } from '../types';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { StatusBadge } from '../components/common/StatusBadge';
import { PriorityBadge } from '../components/common/PriorityBadge';
import {
  Zap,
  Plus,
  Search,
  Edit2,
  Trash2,
  Link2,
  Unlink,
  Calendar,
  FolderGit2,
} from 'lucide-react';

export const EpicsPage: React.FC = () => {
  const {
    epics,
    projects,
    issues,
    createEpic,
    updateEpic,
    deleteEpic,
    updateIssue,
    addToast,
  } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialProject = searchParams.get('project') || 'ALL';
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProject);
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | Epic['status']>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit Epic modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSavingEpic, setIsSavingEpic] = useState(false);
  const [editingEpic, setEditingEpic] = useState<Epic | null>(null);
  const [epicProjectId, setEpicProjectId] = useState<string>(projects[0]?.id || 'proj-1');
  const [epicName, setEpicName] = useState('');
  const [epicSummary, setEpicSummary] = useState('');
  const [epicColor, setEpicColor] = useState('#3b82f6');
  const [epicStatus, setEpicStatus] = useState<Epic['status']>('To Do');
  const [epicDueDate, setEpicDueDate] = useState('');

  // Delete confirmation & linked issues state
  const [deletingEpicId, setDeletingEpicId] = useState<string | null>(null);
  const [managingEpicId, setManagingEpicId] = useState<string | null>(null);
  const [epicIssuesMap, setEpicIssuesMap] = useState<Record<string, Issue[]>>({});
  const [selectedLinkIssueId, setSelectedLinkIssueId] = useState('');

  const handleProjectFilterChange = (value: string) => {
    setSelectedProjectId(value);
    if (value === 'ALL') {
      searchParams.delete('project');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ project: value }, { replace: true });
    }
  };

  const filteredEpics = epics.filter(epic => {
    if (selectedProjectId !== 'ALL' && epic.projectId !== selectedProjectId) return false;
    if (selectedStatus !== 'ALL' && epic.status !== selectedStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const nameMatch = epic.name.toLowerCase().includes(q);
      const descMatch = (epic.description || '').toLowerCase().includes(q);
      const summaryMatch = (epic.summary || '').toLowerCase().includes(q);
      if (!nameMatch && !descMatch && !summaryMatch) return false;
    }
    return true;
  });

  const openCreateModal = () => {
    setEditingEpic(null);
    setEpicProjectId(
      selectedProjectId !== 'ALL' ? selectedProjectId : projects[0]?.id || 'proj-1',
    );
    setEpicName('');
    setEpicSummary('');
    setEpicColor('#3b82f6');
    setEpicStatus('To Do');
    setEpicDueDate('');
    setIsModalOpen(true);
  };

  const openEditModal = (epic: Epic) => {
    setEditingEpic(epic);
    setEpicProjectId(epic.projectId);
    setEpicName(epic.name);
    setEpicSummary(epic.summary || epic.description || '');
    setEpicColor(epic.color || '#3b82f6');
    setEpicStatus(epic.status);
    setEpicDueDate(epic.dueDate ? epic.dueDate.slice(0, 10) : '');
    setIsModalOpen(true);
  };

  const handleSubmitEpic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingEpic || !epicName.trim()) return;

    const values = {
      name: epicName.trim(),
      description: epicSummary.trim() || epicName.trim(),
      summary: epicSummary.trim() || undefined,
      color: epicColor,
      status: epicStatus,
      dueDate: epicDueDate ? new Date(epicDueDate).toISOString() : (editingEpic ? null : undefined),
    };
    setIsSavingEpic(true);
    try {
      const saved = editingEpic
        ? await updateEpic(editingEpic.id, values)
        : await createEpic({ projectId: epicProjectId, ...values });
      if (saved) {
        setIsModalOpen(false);
        setEditingEpic(null);
      }
    } finally {
      setIsSavingEpic(false);
    }
  };

  const handleToggleManageEpic = async (epicId: string) => {
    if (managingEpicId === epicId) {
      setManagingEpicId(null);
      return;
    }
    setManagingEpicId(epicId);
    setSelectedLinkIssueId('');
    try {
      const list = await epicsApi.getEpicIssues(epicId);
      setEpicIssuesMap(prev => ({ ...prev, [epicId]: list }));
    } catch {
      // Fallback to local issues filtered by epicId
    }
  };

  const handleLinkIssueToEpic = async (epicId: string) => {
    if (!selectedLinkIssueId) return;
    try {
      await epicsApi.assignIssue(epicId, selectedLinkIssueId);
      updateIssue(selectedLinkIssueId, { epicId }, { skipRemoteSync: true });
      const list = await epicsApi.getEpicIssues(epicId);
      setEpicIssuesMap(prev => ({ ...prev, [epicId]: list }));
      setSelectedLinkIssueId('');
      addToast('Issue Linked', 'Ticket linked to epic.', 'success');
    } catch (err: any) {
      addToast('Link Failed', err?.message || 'Unable to link ticket to epic.', 'error');
    }
  };

  const handleUnlinkIssueFromEpic = async (epicId: string, issueId: string) => {
    try {
      await epicsApi.removeIssue(epicId, issueId);
      updateIssue(issueId, { epicId: undefined }, { skipRemoteSync: true });
      const list = await epicsApi.getEpicIssues(epicId);
      setEpicIssuesMap(prev => ({ ...prev, [epicId]: list }));
      addToast('Issue Unlinked', 'Ticket unlinked from epic.', 'info');
    } catch (err: any) {
      addToast('Unlink Failed', err?.message || 'Unable to unlink ticket from epic.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
              Epics &amp; Roadmap
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-semibold">
              {filteredEpics.length} Epics
            </span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Organize cross-sprint initiatives, track roadmap progress, and associate project tickets.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition"
        >
          <Plus size={15} className="stroke-[2.5]" />
          <span>Create Epic</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search size={14} className="absolute left-3 top-2.5 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search epics by name or summary..."
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none"
          />
        </div>

        <select
          value={selectedProjectId}
          onChange={e => handleProjectFilterChange(e.target.value)}
          aria-label="Filter epics by project"
          className="text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 px-3 py-1.5 font-medium focus:outline-none"
        >
          <option value="ALL">All Projects</option>
          {projects.map(p => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.key})
            </option>
          ))}
        </select>

        <select
          value={selectedStatus}
          onChange={e => setSelectedStatus(e.target.value as 'ALL' | Epic['status'])}
          aria-label="Filter epics by status"
          className="text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 px-3 py-1.5 font-medium focus:outline-none"
        >
          <option value="ALL">All Statuses</option>
          <option value="To Do">To Do</option>
          <option value="In Progress">In Progress</option>
          <option value="Done">Done</option>
        </select>
      </div>

      {/* Epics Grid */}
      {filteredEpics.length === 0 ? (
        <div className="p-10 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <Zap size={24} className="mx-auto text-purple-400 mb-2" />
          <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            No Epics Found
          </h3>
          <p className="text-xs text-zinc-500 mt-1">
            {searchQuery.trim() || selectedProjectId !== 'ALL' || selectedStatus !== 'ALL'
              ? 'No epics match the current filters.'
              : 'Create an epic to start organizing roadmap initiatives.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredEpics.map(epic => {
            const project = projects.find(p => p.id === epic.projectId);
            const projectIssues = issues.filter(i => i.projectId === epic.projectId);
            const epicIssues =
              epicIssuesMap[epic.id] || projectIssues.filter(i => i.epicId === epic.id);
            const unlinkedProjectIssues = projectIssues.filter(i => i.epicId !== epic.id);
            const completedCount = epicIssues.filter(
              i => i.status === 'Resolved' || i.status === 'Closed',
            ).length;
            const progressPct =
              epicIssues.length > 0 ? Math.round((completedCount / epicIssues.length) * 100) : 0;
            const isManaging = managingEpicId === epic.id;

            return (
              <div
                key={epic.id}
                className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: epic.color || '#3b82f6' }}
                      />
                      <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                        {epic.name}
                      </h2>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(epic)}
                        className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded"
                        title="Edit Epic"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingEpicId(epic.id)}
                        className="p-1 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 rounded"
                        title="Delete Epic"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    {project ? (
                      <Link
                        to={`/projects/${project.id}`}
                        className="inline-flex items-center gap-1 font-mono font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <FolderGit2 size={12} />
                        <span>
                          {project.key} — {project.name}
                        </span>
                      </Link>
                    ) : (
                      <span className="text-zinc-400 font-mono">{epic.projectId}</span>
                    )}

                    <select
                      value={epic.status}
                      onChange={e =>
                        updateEpic(epic.id, { status: e.target.value as Epic['status'] })
                      }
                      aria-label={`Status for ${epic.name}`}
                      className="text-[11px] rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 px-1.5 py-0.5 font-medium focus:outline-none"
                    >
                      <option value="To Do">To Do</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Done">Done</option>
                    </select>
                  </div>

                  <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                    {epic.summary || epic.description || 'No summary provided.'}
                  </p>

                  {epic.dueDate && (
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 font-mono">
                      <Calendar size={12} />
                      <span>Target: {new Date(epic.dueDate).toLocaleDateString()}</span>
                    </div>
                  )}

                  {/* Roadmap progress bar */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-zinc-500">
                        {completedCount} of {epicIssues.length} issues resolved
                      </span>
                      <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                        {progressPct}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${progressPct}%`,
                          backgroundColor: epic.color || '#3b82f6',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Linked Issues Drawer */}
                <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono text-zinc-400">
                      {epicIssues.length} assigned issues
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleManageEpic(epic.id)}
                      className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                    >
                      <Link2 size={12} />
                      <span>{isManaging ? 'Close' : 'Manage Issues'}</span>
                    </button>
                  </div>

                  {isManaging && (
                    <div className="pt-2 space-y-2">
                      <div className="flex gap-1.5">
                        <select
                          value={selectedLinkIssueId}
                          onChange={e => setSelectedLinkIssueId(e.target.value)}
                          className="flex-1 text-[11px] rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-1 text-zinc-900 dark:text-zinc-100"
                        >
                          <option value="">Link issue to epic...</option>
                          {unlinkedProjectIssues.map(pi => (
                            <option key={pi.id} value={pi.id}>
                              {pi.id} — {pi.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!selectedLinkIssueId}
                          onClick={() => handleLinkIssueToEpic(epic.id)}
                          className="px-2 py-1 rounded bg-blue-600 text-white text-[11px] font-semibold disabled:opacity-40"
                        >
                          Link
                        </button>
                      </div>

                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {epicIssues.length === 0 ? (
                          <p className="text-[11px] text-zinc-400 italic">
                            No issues linked to this epic yet.
                          </p>
                        ) : (
                          epicIssues.map(ei => (
                            <div
                              key={ei.id}
                              className="flex items-center justify-between gap-2 text-[11px] bg-zinc-50 dark:bg-zinc-800/60 px-2 py-1 rounded border border-zinc-100 dark:border-zinc-800"
                            >
                              <Link
                                to={`/issues/${ei.id}`}
                                className="truncate font-mono text-zinc-700 dark:text-zinc-300 hover:text-blue-600"
                              >
                                {ei.id}: {ei.title}
                              </Link>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <PriorityBadge priority={ei.priority} size="sm" showText={false} />
                                <StatusBadge status={ei.status} size="sm" />
                                <button
                                  type="button"
                                  onClick={() => handleUnlinkIssueFromEpic(epic.id, ei.id)}
                                  className="text-zinc-400 hover:text-rose-600"
                                  title="Unlink from epic"
                                >
                                  <Unlink size={11} />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Epic Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 max-w-md w-full shadow-2xl">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {editingEpic ? 'Edit Epic' : 'Create Epic'}
            </h3>
            <form onSubmit={handleSubmitEpic} className="mt-4 space-y-3">
              {!editingEpic && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Project *
                  </label>
                  <select
                    value={epicProjectId}
                    onChange={e => setEpicProjectId(e.target.value)}
                    className="w-full text-xs rounded-md border border-zinc-200 dark:border-zinc-700 px-3 py-2 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  >
                    {projects.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.key})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Epic Name *
                </label>
                <input
                  type="text"
                  required
                  value={epicName}
                  onChange={e => setEpicName(e.target.value)}
                  placeholder="e.g. Authentication & RBAC"
                  className="w-full text-xs rounded-md border border-zinc-200 dark:border-zinc-700 px-3 py-2 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Status
                  </label>
                  <select
                    value={epicStatus}
                    onChange={e => setEpicStatus(e.target.value as Epic['status'])}
                    className="w-full text-xs rounded-md border border-zinc-200 dark:border-zinc-700 px-3 py-2 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  >
                    <option value="To Do">To Do</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Done">Done</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Target Due Date
                  </label>
                  <input
                    type="date"
                    value={epicDueDate}
                    onChange={e => setEpicDueDate(e.target.value)}
                    className="w-full text-xs rounded-md border border-zinc-200 dark:border-zinc-700 px-3 py-2 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Tag Color
                </label>
                <input
                  type="color"
                  value={epicColor}
                  onChange={e => setEpicColor(e.target.value)}
                  className="w-full h-8 rounded cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Summary / Scope
                </label>
                <textarea
                  rows={2}
                  value={epicSummary}
                  onChange={e => setEpicSummary(e.target.value)}
                  placeholder="Epic business objective..."
                  className="w-full text-xs rounded-md border border-zinc-200 dark:border-zinc-700 px-3 py-2 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSavingEpic}
                  className="px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEpic}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md"
                >
                  {editingEpic ? 'Save Changes' : 'Create Epic'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Epic Confirm Modal */}
      <ConfirmModal
        isOpen={!!deletingEpicId}
        title="Delete Epic"
        message="Are you sure you want to delete this epic? Linked issues will remain intact with their epic association cleared."
        confirmLabel="Delete Epic"
        isDestructive={true}
        onConfirm={() => {
          if (deletingEpicId) {
            deleteEpic(deletingEpicId);
            setDeletingEpicId(null);
          }
        }}
        onCancel={() => setDeletingEpicId(null)}
      />
    </div>
  );
};
