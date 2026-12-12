/**
 * DormVibe Mock Data Layer
 * Represents evening activity proposals, participants, and curfew rules
 * for the West Wing Boarding House.
 */

export const CURRENT_USER = {
  id: "u-1",
  name: "Alex Vance",
  room: "Room 304",
  telegram: "@alex_vance",
  role: "student", // 'student' | 'prefect' | 'housemaster'
}

export const HOUSE_RULES = {
  name: "West Wing Dormitory",
  curfewTime: "22:30",
  quietHoursStart: "22:00",
  latestAllowedStart: "21:45",
  maxEveningDurationMinutes: 120,
}

export const ACTIVITY_CATEGORIES = [
  "All",
  "Board Games",
  "Music",
  "Study",
  "Sports",
  "Chill",
]

export const ACTIVITY_COVER_PRESETS = [
  {
    id: "catan-cocoa",
    name: "Board Games & Cocoa",
    category: "Board Games",
    keywords: ["catan", "board", "game", "dnd", "monopoly", "cards", "dice", "cocoa"],
    url: "/images/activities/catan-cocoa.svg",
    description: "Hexagonal board game tiles, dice, and steaming mugs of cocoa",
  },
  {
    id: "acoustic-jam",
    name: "Acoustic Jam & Music",
    category: "Music",
    keywords: ["music", "acoustic", "guitar", "jam", "sing", "song", "vocals", "band"],
    url: "/images/activities/acoustic-jam.svg",
    description: "Warm stage lighting, acoustic guitar, and floating musical notes",
  },
  {
    id: "physics-study",
    name: "Study Pod & Chalkboard",
    category: "Study",
    keywords: ["physics", "math", "study", "code", "homework", "exam", "reading", "pod", "induction"],
    url: "/images/activities/physics-study.svg",
    description: "Chalkboard equations, study lamp, open textbooks, and notes",
  },
  {
    id: "blitz-chess",
    name: "Blitz Chess & Tactics",
    category: "Board Games",
    keywords: ["chess", "blitz", "tactics", "timer", "clock", "checkmate"],
    url: "/images/activities/blitz-chess.svg",
    description: "Classic chequered chess board with pieces and dual chess clock",
  },
  {
    id: "table-tennis",
    name: "Table Tennis & Gym",
    category: "Sports",
    keywords: ["table tennis", "ping pong", "sports", "gym", "workout", "fitness", "ball"],
    url: "/images/activities/table-tennis.svg",
    description: "Rec room ping pong table with paddles and ball in motion",
  },
  {
    id: "lofi-tea",
    name: "Lo-Fi Lounge & Tea",
    category: "Chill",
    keywords: ["tea", "chill", "lofi", "lo-fi", "lounge", "relax", "night", "unwind"],
    url: "/images/activities/lofi-tea.svg",
    description: "Steaming teapot, cups, nighttime dormitory window, and headphones",
  },
]

/**
 * Suggests an optimal cover image based on activity title and category
 */
export function suggestImageForActivity(title = "", category = "") {
  const query = `${title} ${category}`.toLowerCase()
  for (const preset of ACTIVITY_COVER_PRESETS) {
    if (preset.keywords.some((kw) => query.includes(kw))) {
      return preset.url
    }
  }
  if (category === "Music") return "/images/activities/acoustic-jam.svg"
  if (category === "Study") return "/images/activities/physics-study.svg"
  if (category === "Sports") return "/images/activities/table-tennis.svg"
  if (category === "Chill") return "/images/activities/lofi-tea.svg"
  return "/images/activities/catan-cocoa.svg"
}

export const MOCK_ACTIVITIES = [
  {
    id: "act-1",
    title: "Settlers of Catan & Cocoa",
    category: "Board Games",
    image: "/images/activities/catan-cocoa.svg",
    description: "Standard 4-island board. Hot chocolate and marshmallows supplied! Fast trading only.",
    location: "Common Room 2B",
    startTime: "20:30",
    durationMinutes: 60, // Ends 21:30 (1 hr before 22:30 curfew)
    host: {
      id: "u-1",
      name: "Alex Vance",
      room: "Room 304",
      telegram: "@alex_vance",
    },
    minQuorum: 4,
    maxCapacity: 6,
    status: "quorum_reached", // 'gathering_quorum' | 'quorum_reached' | 'in_progress' | 'completed' | 'cancelled'
    participants: [
      { id: "u-1", name: "Alex Vance", room: "Room 304", telegram: "@alex_vance", role: "host", joinedAt: "18:15" },
      { id: "u-2", name: "Liam Chen", room: "Room 210", telegram: "@liam_c", role: "mate", joinedAt: "18:30" },
      { id: "u-3", name: "Samira Patel", room: "Room 105", telegram: "@samira_p", role: "mate", joinedAt: "19:00" },
      { id: "u-4", name: "Marcus Brody", room: "Room 308", telegram: "@m_brody", role: "mate", joinedAt: "19:20" },
    ],
    dropouts: [],
    equipmentNeeded: ["Catan 5-6 Expansion", "Electric Kettle", "Paper Cups"],
  },
  {
    id: "act-2",
    title: "Acoustic Guitar & Vocals Jam",
    category: "Music",
    image: "/images/activities/acoustic-jam.svg",
    description: "Casual indie & folk jam session. Bring an acoustic instrument or just sing along.",
    location: "Music Hall Pod",
    startTime: "21:00",
    durationMinutes: 45, // Ends 21:45
    host: {
      id: "u-2",
      name: "Liam Chen",
      room: "Room 210",
      telegram: "@liam_c",
    },
    minQuorum: 4,
    maxCapacity: 8,
    status: "gathering_quorum",
    participants: [
      { id: "u-2", name: "Liam Chen", room: "Room 210", telegram: "@liam_c", role: "host", joinedAt: "18:40" },
      { id: "u-5", name: "Elena Rostova", room: "Room 214", telegram: "@elena_r", role: "mate", joinedAt: "19:10" },
      { id: "u-6", name: "Tariq Mansoor", room: "Room 112", telegram: "@tariq_m", role: "mate", joinedAt: "19:35" },
    ],
    dropouts: [],
    equipmentNeeded: ["Acoustic Guitar", "Capo", "Song Sheets"],
  },
  {
    id: "act-3",
    title: "Physics Exam Study Pod",
    category: "Study",
    image: "/images/activities/physics-study.svg",
    description: "Working through Chapter 5 electromagnetic induction problems together before curfew.",
    location: "Library Pod A",
    startTime: "19:45",
    durationMinutes: 60, // Ends 20:45
    host: {
      id: "u-3",
      name: "Samira Patel",
      room: "Room 105",
      telegram: "@samira_p",
    },
    minQuorum: 3,
    maxCapacity: 5,
    status: "gathering_quorum",
    participants: [
      { id: "u-3", name: "Samira Patel", room: "Room 105", telegram: "@samira_p", role: "host", joinedAt: "17:50" },
      { id: "u-7", name: "David Kim", room: "Room 302", telegram: "@dkim_phys", role: "mate", joinedAt: "18:20" },
    ],
    dropouts: [
      {
        userId: "u-8",
        name: "Jordan Kelly",
        room: "Room 201",
        telegram: "@jkelly_201",
        reason: "Prefect called an emergency floor inspection",
        leftAt: "19:15",
      },
    ],
    equipmentNeeded: ["Halliday & Resnick Textbook", "Scientific Calculator", "Whiteboard Markers"],
  },
  {
    id: "act-4",
    title: "Blitz Chess & Tactics",
    category: "Board Games",
    image: "/images/activities/blitz-chess.svg",
    description: "5+3 blitz games and endgame puzzle sparring. Beginners and masters welcome.",
    location: "Junior Common Room",
    startTime: "20:00",
    durationMinutes: 45, // Ends 20:45
    host: {
      id: "u-4",
      name: "Marcus Brody",
      room: "Room 308",
      telegram: "@m_brody",
    },
    minQuorum: 2,
    maxCapacity: 4,
    status: "quorum_reached",
    participants: [
      { id: "u-4", name: "Marcus Brody", room: "Room 308", telegram: "@m_brody", role: "host", joinedAt: "18:00" },
      { id: "u-9", name: "Zack Taylor", room: "Room 305", telegram: "@ztaylor_chess", role: "mate", joinedAt: "18:10" },
    ],
    dropouts: [],
    equipmentNeeded: ["DGT Chess Clock", "Weighted Pieces Set"],
  },
  {
    id: "act-5",
    title: "Late Tea & Lo-Fi Lounge",
    category: "Chill",
    image: "/images/activities/lofi-tea.svg",
    description: "Low-stimulus tea drinking, quiet chatter, and ambient beats to unwind from evening prep.",
    location: "Kitchen Annex",
    startTime: "21:30",
    durationMinutes: 45, // Ends 22:15 (15 mins before 22:30 curfew)
    host: {
      id: "u-10",
      name: "Chloe Dubois",
      room: "Room 118",
      telegram: "@chloe_d",
    },
    minQuorum: 3,
    maxCapacity: 6,
    status: "gathering_quorum",
    participants: [
      { id: "u-10", name: "Chloe Dubois", room: "Room 118", telegram: "@chloe_d", role: "host", joinedAt: "19:10" },
    ],
    dropouts: [],
    equipmentNeeded: ["Earl Grey Tea Bags", "Bluetooth Speaker"],
  },
]
