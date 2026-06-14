import { CHART_TYPES, type ChartType } from '@/types';
import { chartRegistry } from '@/charts/chartRegistry';
import { LayoutDashboard, Table, StickyNote, Menu, PanelLeftClose, type LucideIcon } from 'lucide-react';
import { chartIcons } from './chartIcons';

interface SidebarProps {
  open: boolean;
  onToggle: () => void;
  onOpenChart: (type: ChartType) => void;
  onAddNote: () => void;
  activeTab: 'dashboard' | 'table';
  onTabChange: (tab: 'dashboard' | 'table') => void;
}

interface ItemProps {
  open: boolean;
  icon: LucideIcon;
  label: string;
  active?: boolean;
  onClick: () => void;
}

function SidebarItem({ open, icon: Icon, label, active = false, onClick }: ItemProps) {
  return (
    <li className="h-10">
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={open ? undefined : label}
        className={`flex h-10 w-full items-center border-l-[3px] bg-transparent text-[15px] text-white hover:cursor-pointer hover:border-l-[#e99d1a] ${
          active ? 'border-l-[#e99d1a]' : 'border-l-transparent'
        } ${open ? 'justify-start gap-3 px-5' : 'justify-center px-0'}`}
      >
        <Icon size={20} aria-hidden="true" className="shrink-0" />
        {open && <span className="truncate">{label}</span>}
      </button>
    </li>
  );
}

export default function Sidebar({
  open,
  onToggle,
  onOpenChart,
  onAddNote,
  activeTab,
  onTabChange,
}: SidebarProps) {
  return (
    <nav
      className={`fixed bottom-0 left-0 top-14 z-50 overflow-hidden transition-[width] duration-300 ease-in-out ${
        open ? 'w-[250px]' : 'w-[70px]'
      }`}
      style={{ background: '#7C4D4D' }}
    >
      <ul className="m-0 h-full list-none overflow-x-hidden overflow-y-auto p-0">
        <li className="h-[65px]">
          <button
            type="button"
            onClick={onToggle}
            aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
            className={`flex h-[65px] w-full items-center bg-transparent text-white hover:cursor-pointer ${
              open ? 'justify-start px-5' : 'justify-center px-0'
            }`}
          >
            {open ? <PanelLeftClose size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
          </button>
        </li>

        <SidebarItem
          open={open}
          icon={LayoutDashboard}
          label="Dashboard"
          active={activeTab === 'dashboard'}
          onClick={() => onTabChange('dashboard')}
        />
        <SidebarItem
          open={open}
          icon={Table}
          label="Tables"
          active={activeTab === 'table'}
          onClick={() => onTabChange('table')}
        />

        {CHART_TYPES.map((type) => (
          <SidebarItem
            key={type}
            open={open}
            icon={chartIcons[type]}
            label={chartRegistry[type].label}
            onClick={() => onOpenChart(type)}
          />
        ))}

        <SidebarItem open={open} icon={StickyNote} label="Add note" onClick={onAddNote} />
      </ul>
    </nav>
  );
}
