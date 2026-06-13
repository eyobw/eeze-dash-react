import type { ChartConfig } from '@/types';
import { chartRegistry } from '@/charts/chartRegistry';
import { useWidgetData } from '@/hooks/useWidgetData';

interface Props {
  config: ChartConfig;
}

export default function ChartRenderer({ config }: Props) {
  const def = chartRegistry[config.type];
  const data = useWidgetData(config);
  return <def.Component data={data} />;
}
