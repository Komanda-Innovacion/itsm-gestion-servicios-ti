import type { Meta, StoryObj } from "@storybook/react";
import { QuizOptionButton } from "./QuizOptionButton";
import { QuestionTimer } from "./QuestionTimer";
import { QuizLeaderboard } from "./QuizLeaderboard";
import type { QuizLeaderboardPayload } from "@/types/quiz";

const meta: Meta = {
  title: "Quiz/Componentes",
  parameters: { layout: "padded" },
};

export default meta;

type Story = StoryObj<typeof meta>;

export const OpcionesKahoot: Story = {
  render: () => (
    <div className="grid max-w-2xl grid-cols-2 gap-3">
      {[0, 1, 2, 3].map((index) => (
        <QuizOptionButton
          key={index}
          index={index}
          text={`Opción ${index + 1}`}
          onClick={() => undefined}
        />
      ))}
    </div>
  ),
};

export const OpcionSeleccionada: Story = {
  render: () => (
    <div className="grid max-w-2xl grid-cols-2 gap-3">
      <QuizOptionButton index={0} text="Respuesta elegida" selected />
      <QuizOptionButton index={1} text="Otra opción" disabled />
    </div>
  ),
};

export const RevisionResultados: Story = {
  render: () => (
    <div className="grid max-w-2xl grid-cols-2 gap-3">
      <QuizOptionButton index={0} text="Correcta" showState correct disabled />
      <QuizOptionButton index={1} text="Selección incorrecta" showState incorrect disabled />
      <QuizOptionButton index={2} text="No seleccionada" showState disabled />
      <QuizOptionButton index={3} text="Otra" showState disabled />
    </div>
  ),
};

export const TimerActivo: Story = {
  render: () => (
    <div className="flex items-end gap-6">
      <QuestionTimer limitSeconds={20} running />
      <QuestionTimer
        limitSeconds={20}
        running
        className="[&_circle]:stroke-red-500 [&_span]:text-red-500"
      />
    </div>
  ),
};

const leaderboardData: QuizLeaderboardPayload = {
  enabled: true,
  totalParticipants: 12,
  entries: [
    { name: "Ana Torres", score: 3850, completed_at: "2026-08-21T10:05:00Z" },
    { name: "Luis García", score: 3620, completed_at: "2026-08-21T10:07:00Z" },
    { name: "María López", score: 3400, completed_at: "2026-08-21T10:09:00Z" },
    { name: "Carlos Ruiz", score: 3100, completed_at: "2026-08-21T10:11:00Z" },
    { name: "Sofía Márquez", score: 2950, completed_at: "2026-08-21T10:12:00Z" },
  ],
};

export const LeaderboardCompleto: Story = {
  render: () => (
    <div className="max-w-xl">
      <QuizLeaderboard data={leaderboardData} />
    </div>
  ),
};

export const LeaderboardCompacto: Story = {
  render: () => (
    <div className="max-w-xl">
      <QuizLeaderboard data={leaderboardData} compact title="Top participantes" />
    </div>
  ),
};

export const LeaderboardDeshabilitado: Story = {
  render: () => (
    <div className="max-w-xl">
      <QuizLeaderboard data={{ enabled: false, entries: [], totalParticipants: 0 }} />
    </div>
  ),
};
