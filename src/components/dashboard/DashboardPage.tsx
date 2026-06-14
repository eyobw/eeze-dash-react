import { useState, useRef, useMemo } from 'react';
import { useDashboard } from '@/context/DashboardContext';
import Sidebar from '@/components/layout/Sidebar';
import PageLayout from '@/components/layout/PageLayout';
import FileUploadPrompt from './FileUploadPrompt';
import DashboardGrid from './DashboardGrid';
import DashboardToolbar from './DashboardToolbar';
import DateRangeControl from './DateRangeControl';
import DataTable from '@/components/table/DataTable';
import ConfigModal from '@/components/modals/ConfigModal';
import DeleteDashboardModal from '@/components/modals/DeleteDashboardModal';
import InlineEdit from '@/components/common/InlineEdit';
import { serializeDashboard, parseDashboardFile, dashboardSlug } from '@/utils/dashboardFile';
import { encodeDashboard, MAX_SHARE_PAYLOAD } from '@/utils/shareLink';
import { applyDateRangeFilter } from '@/utils/dataAnalysis';
import { parseDataFile } from '@/utils/parseDataFile';
import { downloadText } from '@/utils/download';
import { exportPng, exportPdf } from '@/utils/exportImage';
import type { ChartType, ChartConfig } from '@/types';

export default function DashboardPage() {
  const {
    state,
    loadData,
    addWidget,
    updateWidget,
    renameWidget,
    removeWidget,
    updateLayouts,
    clearDashboard,
    setDashboardTitle,
    setDashboardDescription,
    importDashboard,
    setDateFilter,
  } = useDashboard();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'table'>('dashboard');
  const [configType, setConfigType] = useState<ChartType | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  const editingWidget = editingId ? state.widgets.find((w) => w.id === editingId) ?? null : null;

  const tableData = useMemo(
    () => applyDateRangeFilter(state.data ?? [], state.dateFilter),
    [state.data, state.dateFilter]
  );

  const openAdd = (type: ChartType) => {
    setEditingId(null);
    setConfigType(type);
  };

  const openEdit = (id: string) => {
    const widget = state.widgets.find((w) => w.id === id);
    if (widget && widget.config.type !== 'note') {
      setEditingId(id);
      setConfigType(widget.config.type);
    }
  };

  const closeConfig = () => {
    setConfigType(null);
    setEditingId(null);
  };

  const submitConfig = (config: ChartConfig) => {
    if (editingId) updateWidget(editingId, config);
    else addWidget(config);
  };

  const handleExportJson = () => {
    downloadText(`${dashboardSlug(state.title)}.json`, serializeDashboard(state), 'application/json');
  };

  const handleExportPng = () => {
    if (!exportRef.current) return;
    void exportPng(exportRef.current, `${dashboardSlug(state.title)}.png`).catch((e) =>
      setError(e instanceof Error ? e.message : 'Image export failed.')
    );
  };

  const handleExportPdf = () => {
    if (!exportRef.current) return;
    void exportPdf(exportRef.current, `${dashboardSlug(state.title)}.pdf`).catch((e) =>
      setError(e instanceof Error ? e.message : 'Image export failed.')
    );
  };

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = parseDashboardFile(String(reader.result));
      if (result.ok) {
        importDashboard(result.payload);
        setError(null);
      } else {
        setError(result.error);
      }
    };
    reader.onerror = () => setError('Failed to read file.');
    reader.readAsText(file);
  };

  const handleShare = async () => {
    const payload = await encodeDashboard(state);
    if (payload.length > MAX_SHARE_PAYLOAD) {
      setShareNotice(null);
      setError('This dashboard is too large to share by link — use Export JSON instead.');
      return;
    }
    const url = `${location.origin}${location.pathname}#d=${payload}`;
    setError(null);
    try {
      await navigator.clipboard.writeText(url);
      setShareNotice('Link copied. Anyone with the link can view this dashboard’s data.');
    } catch {
      location.hash = `d=${payload}`;
      setShareNotice('Share the link in your address bar — it contains this dashboard’s data.');
    }
  };

  const handleImportData = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = parseDataFile(file.name, String(reader.result));
      if (result.ok) {
        loadData(result.rows);
        setError(null);
      } else {
        setError(result.error);
      }
    };
    reader.onerror = () => setError('Failed to read file.');
    reader.readAsText(file);
  };

  if (!state.data || !state.analysis) {
    return <FileUploadPrompt />;
  }

  return (
    <>
      <Sidebar
        open={sidebarOpen}
        onToggle={() => setSidebarOpen((prev) => !prev)}
        onOpenChart={openAdd}
        onAddNote={() => addWidget({ type: 'note', text: '' })}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      <PageLayout sidebarOpen={sidebarOpen}>
        <DateRangeControl
          dateColumns={state.analysis.dateColumns}
          dateFilter={state.dateFilter}
          onChange={setDateFilter}
        />
        {activeTab === 'dashboard' && (
          <>
            <DashboardToolbar
              onExportJson={handleExportJson}
              onImportFile={handleImportFile}
              onImportData={handleImportData}
              onExportPng={handleExportPng}
              onExportPdf={handleExportPdf}
              onClear={() => setDeleteOpen(true)}
              onShare={() => void handleShare()}
              error={error}
              shareNotice={shareNotice}
            />
            <div ref={exportRef} className="bg-white">
              <InlineEdit
                value={state.title}
                onCommit={setDashboardTitle}
                ariaLabel="Dashboard title"
                placeholder="Untitled dashboard"
                displayClassName="text-xl font-semibold mb-1 block cursor-text"
                inputClassName="text-xl font-semibold mb-1 block w-full border rounded px-1"
              />
              <InlineEdit
                value={state.description}
                onCommit={setDashboardDescription}
                ariaLabel="Dashboard description"
                multiline
                placeholder="Add notes…"
                displayClassName="text-sm text-gray-600 mb-3 block cursor-text whitespace-pre-wrap"
                inputClassName="text-sm text-gray-600 mb-3 block w-full border rounded px-1"
              />
              <DashboardGrid
                widgets={state.widgets}
                layouts={state.layouts}
                onLayoutChange={updateLayouts}
                onRemoveWidget={removeWidget}
                onEditWidget={openEdit}
                onRenameWidget={renameWidget}
                onUpdateNote={(id, text) => updateWidget(id, { type: 'note', text })}
              />
            </div>
          </>
        )}

        {activeTab === 'table' && (
          <DataTable columns={state.analysis.columns} data={tableData} />
        )}
      </PageLayout>

      <ConfigModal
        open={configType !== null}
        type={configType}
        initialConfig={
          editingWidget && editingWidget.config.type !== 'note'
            ? editingWidget.config
            : undefined
        }
        onClose={closeConfig}
        onSubmit={submitConfig}
      />

      <DeleteDashboardModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={clearDashboard}
      />
    </>
  );
}
