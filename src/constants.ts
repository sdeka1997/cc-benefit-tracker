export const STATUS_COLORS = {
  DANGER: 'var(--danger)',
  WARNING: 'var(--warning)',
  SUCCESS: 'var(--success)',
  MUTED: 'var(--text-muted)',
};

export const KPI_COLORS = {
  NEXT_EXPIRY: 'var(--success)', // Default
  AVAILABLE_TODAY: '#06b6d4', // Cyan
  LIFETIME_SAVINGS: '#d946ef', // Fuchsia
};

export const BENEFIT_NAMES = {
  COMPANION_AWARD: '25K Companion Award',
  COMPANION_AWARD_100K: '100K Companion Award',
  COMPANION_FARE: 'Companion Fare',
  GLOBAL_ENTRY: 'Global Entry / TSA PreCheck',
  TRAVEL_CREDIT: 'Travel Credit',
  HOTEL_CREDIT: 'Hotel Credit',
  DOORDASH_CREDIT: 'DoorDash Credit',
  INSTACART_CREDIT: 'Instacart Credit',
  SPLURGE_CREDIT: 'Splurge Credit',
  BLACKLANE_CREDIT: 'Blacklane Credit',
  ADMIRALS_CLUB_PASSES: '4 Admirals Club Passes',
  ALASKA_LOUNGE_PASSES: 'Alaska Lounge Passes',
  ALASKA_WIFI_PASSES: 'Alaska Inflight Wi-Fi Passes',
} as const;

export const DEFAULT_INTERVALS = {
  GLOBAL_ENTRY: 48,
  COMPANION_AWARD: 12,
  ANNUAL_ROLLING: 12,
};

export const TABS = {
  EXPIRING: 'expiring',
  CATEGORY: 'category',
  CARDS: 'cards',
  TRANSFERS: 'transfers',
  PROFILE: 'profile',
} as const;

export type TabType = typeof TABS[keyof typeof TABS];

export const EXPIRY_GROUPS = {
  SOON: 'Expiring within 7 days',
  MONTH: 'Expiring within 30 days',
  QUARTER: 'Expiring within 90 days',
  LATER: 'Later',
  FULLY_USED: 'Fully Used',
} as const;

export const EXPIRY_ORDER = [
  EXPIRY_GROUPS.SOON,
  EXPIRY_GROUPS.MONTH,
  EXPIRY_GROUPS.QUARTER,
  EXPIRY_GROUPS.LATER,
  EXPIRY_GROUPS.FULLY_USED,
];


export const TRAVEL_CATEGORIES = ['Air Travel', 'Lodging', 'Travel Credit', 'Travel'] as const;

export const ENTRY_LIMITS = { cardCopies: 20, certificates: 20 } as const;
