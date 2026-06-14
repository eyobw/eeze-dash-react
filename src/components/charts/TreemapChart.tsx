import { Treemap, Tooltip, ResponsiveContainer } from 'recharts';
import type { FrequencyDatum } from '@/types';
import { toRechartsBar } from '@/utils/chartDataTransformers';

interface Props {
  data: FrequencyDatum[];
}

export default function TreemapChart({ data }: Props) {
  const chartData = toRechartsBar(data); // [{ name, value }]

  return (
    <ResponsiveContainer width="100%" height="100%">
      <Treemap
        data={chartData}
        dataKey="value"
        nameKey="name"
        aspectRatio={4 / 3}
        stroke="#fff"
        fill="#8884d8"
      >
        <Tooltip />
      </Treemap>
    </ResponsiveContainer>
  );
}
