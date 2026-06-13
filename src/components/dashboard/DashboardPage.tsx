import { useState } from 'react';
import { useDashboard } from '@/context/DashboardContext';
import Sidebar from '@/components/layout/Sidebar';
import PageLayout from '@/components/layout/PageLayout';
import FileUploadPrompt from './FileUploadPrompt';
import DashboardGrid from './DashboardGrid';
import DataTable from '@/components/table/DataTable';
import ConfigModal from '@/components/modals/ConfigModal';
import DeleteDashboardModal from '@/components/modals/DeleteDashboardModal';
import type { ChartType } from '@/types';

export default function DashboardPage() {
  const { state, addWidget, removeWidget, updateLayouts, clearDashboard } = useDashboard();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'table'>('dashboard');
  const [configType, setConfigType] = useState<ChartType | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (!state.data || !state.analysis) {
    return <FileUploadPrompt />;
  }

  return (
    <>
      <Sidebar
        open={sidebarOpen}
        onToggle={() => setSidebarOpen((prev) => !prev)}
        onOpenChart={setConfigType}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      <PageLayout sidebarOpen={sidebarOpen}>
        {activeTab === 'dashboard' && (
          <>
            <h3 className="text-xl font-semibold mb-2">Dashboard</h3>
            <button
              onClick={() => setDeleteOpen(true)}
              className="mb-4 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Clear Dashboard
            </button>

            <DashboardGrid
              widgets={state.widgets}
              layouts={state.layouts}
              onLayoutChange={updateLayouts}
              onRemoveWidget={removeWidget}
            />
          </>
        )}

        {activeTab === 'table' && (
          <DataTable columns={state.analysis.columns} data={state.data} />
        )}
      </PageLayout>

      <ConfigModal
        open={configType !== null}
        type={configType}
        onClose={() => setConfigType(null)}
        onSubmit={(config) => addWidget(config)}
      />

      <DeleteDashboardModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={clearDashboard}
      />
    </>
  );
}
