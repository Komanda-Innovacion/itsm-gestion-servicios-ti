import React from "react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";

interface TonerCostChartProps {
  data: Array<{ unit: string; costPerPrint: number; color: string }>;
  overallAverage: number;
}

const TonerCostChart: React.FC<TonerCostChartProps> = ({ data, overallAverage }) => {
  // Sort by cost (ascending - most efficient first) and apply color coding
  const chartData = [...data]
    .sort((a, b) => a.costPerPrint - b.costPerPrint)
    .map((item) => ({
      ...item,
      fill:
        item.costPerPrint <= overallAverage * 0.9
          ? "#4caf50" // Green - efficient
          : item.costPerPrint <= overallAverage * 1.1
            ? "#ffc105" // Yellow - average
            : "#ff4281", // Red - inefficient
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
            {`Costo por impresión: $${payload[0].value.toFixed(4)}`}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 text-xs">
        <div className="flex items-center gap-1">
          <div className="w-2 h-2 bg-green-500 rounded"></div>
          <span>Eficiente</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-2 h-2 bg-yellow-500 rounded"></div>
          <span>Promedio</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-2 h-2 bg-red-500 rounded"></div>
          <span>Ineficiente</span>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 60 }}>
          <XAxis dataKey="unit" fontSize={10} angle={-45} textAnchor="end" height={60} />
          <YAxis fontSize={10} tickFormatter={(value) => `$${value.toFixed(3)}`} />
          <Tooltip content={<CustomTooltip />} />
          <Bar dataKey="costPerPrint" radius={[4, 4, 0, 0]} minPointSize={5} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default TonerCostChart;
