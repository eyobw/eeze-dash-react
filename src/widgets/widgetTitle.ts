import type { Widget, WidgetConfig } from '@/types';
import { makeWidgetName } from '@/charts/chartRegistry';

/** The auto-generated name for a widget config (no user override). */
export function defaultName(config: WidgetConfig): string {
  if (config.type === 'note') return 'Note';
  return makeWidgetName(config);
}

/** The title shown for a widget: the user override if set (non-empty), else the auto name. */
export function widgetTitle(widget: Widget): string {
  return widget.name || defaultName(widget.config);
}
