import type { Widget } from '@/types';
import { chartRegistry } from '@/charts/chartRegistry';
import { useWidgetData } from '@/hooks/useWidgetData';

interface Props {
  widget: Widget;
}

export default function ChartRenderer({ widget }: Props) {
  const def = chartRegistry[widget.config.type];
  const data = useWidgetData(widget.config);
  return <def.Component data={data} />;
}
