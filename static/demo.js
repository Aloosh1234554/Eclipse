export const demoProfile = {
  user: "Luna",
  guilds: [
    { id: "1", name: "Solar Haven" },
    { id: "2", name: "Lunar Lounge" },
  ],
};
const initial = {
  config: {
    music: { enabled: true, channel: null },
    welcome: {
      enabled: true,
      channel: "1",
      role: "1",
      message: "Welcome to {server}, {user}! You’re member #{count}.",
    },
    tickets: {
      enabled: true,
      panel: "2",
      log: "3",
      support: "2",
      categories: ["General Support", "Report", "VIP"],
    },
    levels: {
      enabled: true,
      channel: "4",
      rate: 15,
      cooldown: 60,
      rewards: [
        { role: "3", level: 5 },
        { role: "4", level: 10 },
      ],
    },
  },
  revision: 0,
  members: 12846,
  channelCount: 48,
  roleCount: 26,
  latency: 32,
  channels: [
    "welcome",
    "help-desk",
    "ticket-logs",
    "level-ups",
    "general",
    "music",
  ].map((name, i) => ({
    name: "# " + name,
    id: String(i + 1),
    private: i === 2,
  })),
  roles: ["Member", "Support", "Cosmonaut", "Solar Elite", "Stargazer"].map(
    (name, i) => ({ name, id: String(i + 1), assignable: i !== 1 }),
  ),
  stats: {
    open: 8,
    joins: [24, 41, 29, 55, 39, 48, 76],
    tickets: [3, 7, 5, 4, 8, 5, 10],
    xp: [8200, 13600, 12200, 18700, 15100, 21500, 29200],
  },
  top: ["Nova", "Kairo", "Aurora", "Orion", "Nyx"].map((name, i) => {
    let xp = [128450, 98200, 87350, 76400, 62950][i];
    return { name, xp, level: Math.floor(Math.sqrt(xp / 100)) };
  }),
};
const second = structuredClone(initial);
second.members = 842;
second.stats = {
  open: 0,
  joins: [1, 2, 4, 0, 7, 0, 4],
  tickets: [0, 0, 0, 0, 0, 0, 0],
  xp: [140, 375, 475, 925, 580, 325, 815],
};
second.config.tickets.enabled = false;
second.top = [];
export const samples = { 1: initial, 2: second };
