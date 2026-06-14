import type { Widget } from '@/types';
import ChartRenderer from '@/components/charts/ChartRenderer';
import ChartErrorBoundary from '@/components/common/ChartErrorBoundary';
import NoteWidget from './NoteWidget';
import InlineEdit from '@/components/common/InlineEdit';
import { widgetTitle } from '@/widgets/widgetTitle';

interface Props {
  widget: Widget;
  onRemove: (id: string) => void;
  onEdit: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onUpdateNote: (id: string, text: string) => void;
}

export default function WidgetCard({ widget, onRemove, onEdit, onRename, onUpdateNote }: Props) {
  return (
    <div className="widget-card h-full border border-gray-300 bg-white relative pt-9">
      {/* Header - drag handle */}
      <div className="drag-handle bg-gray-200 px-2.5 border border-gray-300 cursor-move absolute w-full h-9 top-0 left-0 flex items-center justify-between">
        <InlineEdit
          value={widgetTitle(widget)}
          onCommit={(name) => onRename(widget.id, name)}
          ariaLabel="Rename widget"
          placeholder="Untitled"
          displayClassName="text-sm font-medium truncate flex-1 cursor-text"
          inputClassName="text-sm font-medium flex-1 border rounded px-1"
        />
        <div className="flex items-center gap-2 ml-2">
          {widget.config.type !== 'note' && (
            <button
              type="button"
              onClick={() => onEdit(widget.id)}
              className="text-gray-400 hover:text-blue-500 text-sm leading-none"
              title="Edit chart"
            >
              &#9998;
            </button>
          )}
          <button
            type="button"
            onClick={() => onRemove(widget.id)}
            className="text-gray-400 hover:text-red-500 text-lg leading-none"
            title="Remove chart"
          >
            &times;
          </button>
        </div>
      </div>

      {/* Chart content */}
      <div className="h-[calc(100%-36px)] p-1">
        {widget.config.type === 'note' ? (
          <NoteWidget
            text={widget.config.text}
            onChange={(text) => onUpdateNote(widget.id, text)}
          />
        ) : (
          <ChartErrorBoundary>
            <ChartRenderer config={widget.config} />
          </ChartErrorBoundary>
        )}
      </div>
    </div>
  );
}
