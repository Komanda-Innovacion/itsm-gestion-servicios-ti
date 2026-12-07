import React from "react";
import { Triangle, Diamond, Circle, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { QUIZ_OPTION_STYLES } from "@/types/quiz";

interface QuizOptionButtonProps {
  index: number;
  text: string;
  onClick?: () => void;
  disabled?: boolean;
  selected?: boolean;
  correct?: boolean;
  incorrect?: boolean;
  showState?: boolean;
  className?: string;
}

const ShapeIcon: Record<string, React.ComponentType<{ className?: string }>> = {
  triangle: Triangle,
  diamond: Diamond,
  circle: Circle,
  square: Square,
};

export const QuizOptionButton: React.FC<QuizOptionButtonProps> = ({
  index,
  text,
  onClick,
  disabled = false,
  selected = false,
  correct = false,
  incorrect = false,
  showState = false,
  className,
}) => {
  const style = QUIZ_OPTION_STYLES[index % QUIZ_OPTION_STYLES.length];
  const Shape = ShapeIcon[style.shape];

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "group relative flex min-h-[72px] w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-base font-semibold text-white shadow-md transition-all",
        "hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0",
        style.color,
        selected && !showState && "ring-4 ring-white/80 scale-[1.02]",
        showState && correct && "bg-emerald-600 hover:bg-emerald-600 ring-4 ring-emerald-200",
        showState && incorrect && "bg-slate-500 hover:bg-slate-500 opacity-70",
        showState && !correct && !incorrect && "opacity-50 hover:translate-y-0",
        disabled && "cursor-not-allowed opacity-90",
        className,
      )}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/25">
        <Shape className="h-5 w-5" />
      </span>
      <span className="flex-1 leading-snug">{text}</span>
    </button>
  );
};
