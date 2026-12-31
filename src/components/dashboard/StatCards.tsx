import { motion, useReducedMotion, type Variants } from "framer-motion";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { parseAnimatedValue } from "@/lib/animatedValue";
import { enterTransition, staggerStep } from "@/lib/motion";

type StatCardProps = {
  stats: {
    id: number;
    title: string;
    value: string | number;
    icon: React.ElementType;
    change?: string | number | null;
    color: string;
    section: "equipment" | "financial" | "toner" | "transfer";
  }[];
};

const StatCards: React.FC<StatCardProps> = ({ stats }) => {
  const reduceMotion = useReducedMotion();
  const equipmentStats = stats.filter((stat) => stat.section === "equipment");
  const financialStats = stats.filter((stat) => stat.section === "financial");
  const tonerStats = stats.filter((stat) => stat.section === "toner");
  const transferStats = stats.filter((stat) => stat.section === "transfer");

  const formatChange = (change: string | number | null) => {
    if (change === null || change === undefined) return null;
    const numericChange = typeof change === "string" ? parseFloat(change) : change;
    if (isNaN(numericChange)) return null;

    const isPositive = numericChange > 0;
    const isNegative = numericChange < 0;
    const isNeutral = numericChange === 0;

    return {
      value: Math.abs(numericChange).toFixed(1),
      isPositive,
      isNegative,
      isNeutral,
    };
  };

  const listVariants: Variants = reduceMotion
    ? { hidden: {}, visible: {} }
    : {
        hidden: {},
        visible: {
          transition: { staggerChildren: staggerStep, delayChildren: 0.04 },
        },
      };

  const itemVariants: Variants = reduceMotion
    ? { hidden: { opacity: 1, y: 0 }, visible: { opacity: 1, y: 0 } }
    : {
        hidden: { opacity: 0, y: 10 },
        visible: {
          opacity: 1,
          y: 0,
          transition: enterTransition,
        },
      };

  const renderKPI = (stat: (typeof stats)[0]) => {
    const changeData = formatChange(stat.change);
    const animatedValue = parseAnimatedValue(stat.value);

    return (
      <motion.li key={stat.id} variants={itemVariants}>
        <article className="instrument-panel card-hover relative overflow-hidden h-full">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-signal/30" />

          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="instrument-label">{stat.title}</span>
              <div
                className={cn("h-8 w-8 rounded-lg flex items-center justify-center", "bg-muted/50")}
              >
                <stat.icon className={cn("h-4 w-4", stat.color)} />
              </div>
            </div>

            <div className="flex items-baseline gap-1.5 mb-2">
              <span className="instrument-value text-2xl">
                {animatedValue ? (
                  <AnimatedNumber
                    value={animatedValue.value}
                    prefix={animatedValue.prefix}
                    suffix={animatedValue.suffix}
                    format={animatedValue.format}
                  />
                ) : (
                  stat.value
                )}
              </span>
            </div>

            {changeData ? (
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold",
                    changeData.isPositive && "bg-emerald-500/10 text-emerald-500",
                    changeData.isNegative && "bg-rose-500/10 text-rose-500",
                    changeData.isNeutral && "bg-muted text-muted-foreground",
                  )}
                >
                  {changeData.isPositive && "↑"}
                  {changeData.isNegative && "↓"}
                  {changeData.isNeutral && "→"}
                  {changeData.isNeutral ? "Sin cambios" : `${changeData.value}%`}
                </span>
                <span className="text-[11px] text-muted-foreground">vs periodo anterior</span>
              </div>
            ) : (
              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                Sin datos de comparación
              </span>
            )}
          </div>
        </article>
      </motion.li>
    );
  };

  const renderSection = (sectionStats: typeof stats, title: string) => (
    <motion.div
      className="bento"
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.04 } },
      }}
    >
      <div className="flex items-center gap-2 mb-3">
        <span className="h-1 w-1 rounded-full bg-signal" />
        <span className="dashboard-section-title">{title}</span>
      </div>
      <motion.ul
        className="bento-grid grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 list-none m-0 p-0"
        variants={listVariants}
      >
        {sectionStats.map((stat) => renderKPI(stat))}
      </motion.ul>
      <div className="bento-indicator" aria-hidden="true" />
    </motion.div>
  );

  return (
    <div className="space-y-6">
      {equipmentStats.length > 0 && renderSection(equipmentStats, "Información de Equipos")}
      {financialStats.length > 0 && renderSection(financialStats, "Información Financiera")}
      {tonerStats.length > 0 && renderSection(tonerStats, "KPIs de Tóner")}
      {transferStats.length > 0 && renderSection(transferStats, "Transferencias")}
    </div>
  );
};

export default StatCards;
