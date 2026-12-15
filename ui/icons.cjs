const icons = require("lucide");
const names =
  "LayoutDashboard Music2 Hand Ticket TrendingUp Settings2 Users Hash Shield Shapes LogOut ChevronDown ChevronsUpDown ChevronRight ExternalLink Menu X RefreshCw Check ArrowUpRight Sparkles Trophy Medal Zap Radio CircleHelp MessagesSquare Plus Trash2 Save Send MessageSquare Crown Signal Activity CalendarDays Layers ArrowLeft Bot Info Eye PanelLeft UserRound ChartNoAxesCombined Orbit Globe ShieldCheck ClipboardList Star WandSparkles CircleCheck".split(
    " ",
  );
const symbols = names.map((name) => {
  const paths = icons[name][2]
    .map(([tag, attrs]) => {
      const values = Object.entries(attrs)
        .filter(([k]) => k !== "key")
        .map(([k, v]) => k + '="' + v + '"');
      return "<" + tag + " " + values.join(" ") + "/>";
    })
    .join("");
  return '<symbol viewBox="0 0 24 24" id="' + name + '">' + paths + "</symbol>";
});
require("fs").writeFileSync(
  "static/icons.svg",
  '<svg xmlns="http://www.w3.org/2000/svg">' + symbols.join("") + "</svg>",
);
