import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchTicketSentimentHistory } from "@/services/ticketSentimentService";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

interface SentimentEvolutionChartProps {
  ticketId: string;
}

export function SentimentEvolutionChart({ ticketId }: SentimentEvolutionChartProps) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["ticket-sentiment-history", ticketId],
    queryFn: () => fetchTicketSentimentHistory(ticketId),
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) return <Skeleton className="h-[260px] w-full" />;
  if (data.length < 2) return null;

  const chartData = data.map((item) => ({
    fecha: format(parseISO(item.analyzed_at), "dd/MM HH:mm", { locale: es }),
    sentimiento: item.sentiment === "positive" ? 1 : item.sentiment === "negative" ? -1 : 0,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Evolución del sentimiento</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="fecha" tick={{ fontSize: 10 }} />
              <YAxis domain={[-1, 1]} ticks={[-1, 0, 1]} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(value: number) => [value === 1 ? "Positivo" : value === -1 ? "Negativo" : "Neutral", "Sentimiento"]} />
              <Line type="monotone" dataKey="sentimiento" stroke="#6366f1" strokeWidth={2} dot />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
