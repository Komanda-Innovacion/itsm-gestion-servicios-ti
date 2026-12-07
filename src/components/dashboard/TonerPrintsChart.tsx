import React from "react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";
import { getChartColor } from "@/utils/chartColors";

interface TonerPrintsChartProps {
  data: Array<{ unit: string; avgPrints: number; color: string }>;
  overallAverage: number;
}

const TonerPrintsChart: React.FC<TonerPrintsChartProps> = ({ data, overallAverage }) => {
  // Sort and assign colors
  const chartData = [...data]
    .sort((a, b) => b.avgPrints - a.avgPrints)
    .map((item, index) => ({
      ...item,
      fill: getChartColor(index),
    }));

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div
          style={{
            backgroundColor: "#000",
            border: "1px solid #333",
            borderRadius: "4px",
            padding: "8px",
            color: "#fff",
          }}
        >
          <p style={{ color: "#fff", margin: 0, fontWeight: "bold" }}>{`${label}`}</p>
          <p style={{ color: "#fff", margin: 0 }}>
            {`Promedio: ${payload[0].value.toLocaleString()} impresiones`}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <ResponsiveContainer width="100%" height={250}>
      <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
        <XAxis dataKey="unit" fontSize={10} angle={-45} textAnchor="end" height={60} />
        <YAxis fontSize={10} tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`} />
        <Tooltip content={<CustomTooltip />} />
        <Bar dataKey="avgPrints" radius={[4, 4, 0, 0]} minPointSize={5} />
      </BarChart>
    </ResponsiveContainer>
  );
};

export default TonerPrintsChart;
