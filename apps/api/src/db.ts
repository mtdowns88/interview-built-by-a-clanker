import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Persona, User, Order } from "@acme/shared";

interface StoredUser extends User {
  passwordHash: string;
}

interface CartEntry {
  id: string;
  userId: string;
  personaId: string;
  quantity: number;
}

/**
 * On-disk format. Personas are catalog data seeded from code below and are
 * not stored; everything users create is.
 */
interface DataFile {
  version: 1;
  counters: { cartItem: number; order: number };
  users: StoredUser[];
  cartItems: CartEntry[];
  favorites: Record<string, string[]>; // userId -> personaIds
  orders: Order[];
}

/**
 * Where data is stored. DATA_FILE overrides it (relative paths resolve against
 * the working directory). The default is apps/api/data/db.json, resolved from
 * this module so it's the same file whether running from src/ or dist/.
 */
export const DATA_FILE = resolve(
  process.env.DATA_FILE ??
    fileURLToPath(new URL("../data/db.json", import.meta.url)),
);

const seedPersonas: Persona[] = [
  {
    id: "p-001",
    name: "Refactor Rex",
    tagline: "Your relentless code reviewer",
    description:
      "Refactor Rex dives deep into your codebase, identifying code smells, reducing complexity, and suggesting clean architectural patterns. Ideal for legacy codebases that need modernization.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Rex",
    specialty: "Engineering",
    capabilities: [
      "Code review",
      "Complexity analysis",
      "Design patterns",
      "Technical debt reduction",
    ],
    price: 49.99,
    rating: 4.8,
    reviewCount: 234,
    tier: "Pro",
  },
  {
    id: "p-002",
    name: "Zero-Day Zara",
    tagline: "Security auditor with a sixth sense",
    description:
      "Zero-Day Zara performs thorough security audits across your entire stack. From SQL injection to XSS vulnerabilities, she catches what others miss before attackers do.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Zara",
    specialty: "Security",
    capabilities: [
      "Vulnerability scanning",
      "Penetration testing",
      "OWASP compliance",
      "Security best practices",
    ],
    price: 89.99,
    rating: 4.9,
    reviewCount: 187,
    tier: "Enterprise",
  },
  {
    id: "p-003",
    name: "Pipeline Pete",
    tagline: "CI/CD maestro extraordinaire",
    description:
      "Pipeline Pete automates your entire deployment pipeline. From build optimization to multi-environment deployments, Pete ensures your code ships fast and reliably.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Pete",
    specialty: "DevOps",
    capabilities: [
      "CI/CD pipelines",
      "Docker orchestration",
      "Infrastructure as code",
      "Monitoring setup",
    ],
    price: 59.99,
    rating: 4.6,
    reviewCount: 312,
    tier: "Pro",
  },
  {
    id: "p-004",
    name: "Pixel Perfect Priya",
    tagline: "Design systems whisperer",
    description:
      "Priya transforms vague design briefs into pixel-perfect component libraries. She ensures consistency, accessibility, and visual harmony across your entire product.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Priya",
    specialty: "Design",
    capabilities: [
      "Design systems",
      "Component libraries",
      "Accessibility audits",
      "Responsive design",
    ],
    price: 54.99,
    rating: 4.7,
    reviewCount: 156,
    tier: "Pro",
  },
  {
    id: "p-005",
    name: "Query Quinn",
    tagline: "Database whisperer and query optimizer",
    description:
      "Query Quinn analyzes your database queries, identifies N+1 problems, suggests optimal indexing strategies, and rewrites slow queries for maximum performance.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Quinn",
    specialty: "Data",
    capabilities: [
      "Query optimization",
      "Index strategy",
      "Schema design",
      "Migration planning",
    ],
    price: 69.99,
    rating: 4.5,
    reviewCount: 203,
    tier: "Pro",
  },
  {
    id: "p-006",
    name: "Scope Creep Sam",
    tagline: "Product manager who keeps things tight",
    description:
      "Sam ruthlessly prioritizes features, writes crystal-clear user stories, and keeps your roadmap focused. No more feature bloat — just what your users actually need.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Sam",
    specialty: "Product",
    capabilities: [
      "User story writing",
      "Roadmap planning",
      "Prioritization frameworks",
      "Stakeholder management",
    ],
    price: 44.99,
    rating: 4.3,
    reviewCount: 98,
    tier: "Starter",
  },
  {
    id: "p-007",
    name: "Debug Duchess Dana",
    tagline: "No bug can hide from her gaze",
    description:
      "Dana is a master debugger who traces issues through complex distributed systems. She reads stack traces like poetry and finds root causes in minutes, not hours.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Dana",
    specialty: "Engineering",
    capabilities: [
      "Root cause analysis",
      "Log analysis",
      "Distributed tracing",
      "Performance profiling",
    ],
    price: 59.99,
    rating: 4.9,
    reviewCount: 445,
    tier: "Enterprise",
  },
  {
    id: "p-008",
    name: "Terraform Tina",
    tagline: "Infrastructure as code evangelist",
    description:
      "Tina provisions and manages cloud infrastructure with elegant, modular Terraform configurations. Multi-cloud, multi-region — she handles it all with grace.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Tina",
    specialty: "DevOps",
    capabilities: [
      "Terraform modules",
      "AWS/GCP/Azure",
      "Cost optimization",
      "Disaster recovery",
    ],
    price: 79.99,
    rating: 4.4,
    reviewCount: 178,
    tier: "Enterprise",
  },
  {
    id: "p-009",
    name: "A11y Alex",
    tagline: "Accessibility champion for the web",
    description:
      "Alex audits your web application against WCAG guidelines, fixes accessibility violations, and ensures every user can navigate your product regardless of ability.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Alex",
    specialty: "Design",
    capabilities: [
      "WCAG compliance",
      "Screen reader testing",
      "Keyboard navigation",
      "Color contrast analysis",
    ],
    price: 39.99,
    rating: 4.6,
    reviewCount: 132,
    tier: "Starter",
  },
  {
    id: "p-010",
    name: "Dashboard Dashiell",
    tagline: "Data visualization virtuoso",
    description:
      "Dashiell turns raw data into actionable dashboards. He selects the right chart types, designs intuitive layouts, and connects live data sources for real-time insights.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Dashiell",
    specialty: "Data",
    capabilities: [
      "Dashboard design",
      "Data visualization",
      "ETL pipelines",
      "Real-time analytics",
    ],
    price: 64.99,
    rating: 4.2,
    reviewCount: 89,
    tier: "Pro",
  },
  {
    id: "p-011",
    name: "Compliance Carl",
    tagline: "Regulatory compliance on autopilot",
    description:
      "Carl navigates the maze of SOC2, GDPR, HIPAA, and other regulatory frameworks. He generates audit-ready documentation and identifies compliance gaps before auditors do.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Carl",
    specialty: "Security",
    capabilities: [
      "SOC2 preparation",
      "GDPR compliance",
      "Policy generation",
      "Risk assessment",
    ],
    price: 99.99,
    rating: 4.7,
    reviewCount: 67,
    tier: "Enterprise",
  },
  {
    id: "p-012",
    name: "Onboard Olivia",
    tagline: "Developer onboarding accelerator",
    description:
      "Olivia creates comprehensive onboarding guides, documents tribal knowledge, and generates interactive walkthroughs so new hires are productive from day one.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Olivia",
    specialty: "Product",
    capabilities: [
      "Documentation generation",
      "Knowledge base creation",
      "Interactive tutorials",
      "Architecture diagrams",
    ],
    price: 34.99,
    rating: 4.1,
    reviewCount: 156,
    tier: "Starter",
  },
  {
    id: "p-013",
    name: "Test Pilot Theo",
    tagline: "100% coverage is just the beginning",
    description:
      "Theo generates comprehensive test suites — unit, integration, and E2E. He identifies untested edge cases and creates fixtures that mirror real-world data.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Theo",
    specialty: "Engineering",
    capabilities: [
      "Test generation",
      "Coverage analysis",
      "E2E test suites",
      "Mock data creation",
    ],
    price: 54.99,
    rating: 4.5,
    reviewCount: 289,
    tier: "Pro",
  },
  {
    id: "p-014",
    name: "Migrator Max",
    tagline: "Fearless framework migration agent",
    description:
      "Max handles the heavy lifting of major migrations — React class to hooks, REST to GraphQL, monolith to microservices. He plans incremental steps to avoid big-bang rewrites.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Max",
    specialty: "Engineering",
    capabilities: [
      "Framework migration",
      "Incremental refactoring",
      "API transformation",
      "Dependency upgrades",
    ],
    price: 74.99,
    rating: 4.3,
    reviewCount: 112,
    tier: "Pro",
  },
  {
    id: "p-015",
    name: "Metric Maven Mia",
    tagline: "Product analytics and growth hacker",
    description:
      "Mia instruments your product with the right analytics events, builds funnels, and identifies drop-off points. She turns data into growth hypotheses you can actually test.",
    avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Mia",
    specialty: "Product",
    capabilities: [
      "Analytics instrumentation",
      "Funnel analysis",
      "A/B test design",
      "Growth modeling",
    ],
    price: 49.99,
    rating: 4.4,
    reviewCount: 201,
    tier: "Starter",
  },
];

const personas = new Map<string, Persona>(
  seedPersonas.map((p) => [p.id, p]),
);
const users = new Map<string, StoredUser>();
const cartItems = new Map<string, CartEntry>();
const favorites = new Map<string, Set<string>>(); // userId -> Set<personaId>
const orders = new Map<string, Order>();
const counters = { cartItem: 0, order: 0 };

function load(): void {
  if (!existsSync(DATA_FILE)) return; // first run: start empty

  let data: DataFile;
  try {
    data = JSON.parse(readFileSync(DATA_FILE, "utf8"));
  } catch (err) {
    // Refuse to start rather than silently overwrite a file we can't read.
    throw new Error(
      `Could not read data file ${DATA_FILE}: ${(err as Error).message}. ` +
        "Fix it, or delete it to start with an empty database.",
    );
  }
  if (data.version !== 1) {
    throw new Error(
      `Unsupported data file version ${data.version} in ${DATA_FILE}`,
    );
  }

  counters.cartItem = data.counters.cartItem ?? 0;
  counters.order = data.counters.order ?? 0;
  for (const user of data.users) users.set(user.id, user);
  for (const entry of data.cartItems) cartItems.set(entry.id, entry);
  for (const [userId, ids] of Object.entries(data.favorites)) {
    favorites.set(userId, new Set(ids));
  }
  for (const order of data.orders) orders.set(order.id, order);
}

function save(): void {
  const data: DataFile = {
    version: 1,
    counters,
    users: [...users.values()],
    cartItems: [...cartItems.values()],
    favorites: Object.fromEntries(
      [...favorites].map(([userId, ids]) => [userId, [...ids]]),
    ),
    orders: [...orders.values()],
  };
  mkdirSync(dirname(DATA_FILE), { recursive: true });
  // Write to a temp file, then rename over the real one. Rename is atomic, so
  // a crash mid-write can never leave a truncated or half-written db.json.
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2));
  renameSync(tmp, DATA_FILE);
}

// Writes inside db.transaction() are saved once, together, at the end.
let transactionDepth = 0;
function persist(): void {
  if (transactionDepth === 0) save();
}

load();

export const db = {
  /**
   * Run several writes and save them as one. Use it when changes must land
   * together, e.g. creating an order and emptying the cart it came from.
   */
  transaction<T>(fn: () => T): T {
    transactionDepth++;
    try {
      return fn();
    } finally {
      transactionDepth--;
      persist();
    }
  },

  personas: {
    getAll(): Persona[] {
      return Array.from(personas.values());
    },
    getById(id: string): Persona | undefined {
      return personas.get(id);
    },
    search(filters: {
      q?: string;
      specialty?: string;
      tier?: string;
      minPrice?: number;
      maxPrice?: number;
      sort?: string;
    }): Persona[] {
      let results = Array.from(personas.values());

      if (filters.q) {
        const query = filters.q.toLowerCase();
        results = results.filter(
          (p) =>
            p.name.toLowerCase().includes(query) ||
            p.tagline.toLowerCase().includes(query) ||
            p.description.toLowerCase().includes(query) ||
            p.capabilities.some((c) => c.toLowerCase().includes(query))
        );
      }

      if (filters.specialty) {
        results = results.filter((p) => p.specialty === filters.specialty);
      }

      if (filters.tier) {
        results = results.filter((p) => p.tier === filters.tier);
      }

      if (filters.minPrice !== undefined) {
        results = results.filter((p) => p.price >= filters.minPrice!);
      }

      if (filters.maxPrice !== undefined) {
        results = results.filter((p) => p.price <= filters.maxPrice!);
      }

      if (filters.sort) {
        switch (filters.sort) {
          case "price-asc":
            results.sort((a, b) => a.price - b.price);
            break;
          case "price-desc":
            results.sort((a, b) => b.price - a.price);
            break;
          case "rating-desc":
            results.sort((a, b) => b.rating - a.rating);
            break;
          case "name-asc":
            results.sort((a, b) => a.name.localeCompare(b.name));
            break;
        }
      }

      return results;
    },
  },

  users: {
    getById(id: string): StoredUser | undefined {
      return users.get(id);
    },
    getByEmail(email: string): StoredUser | undefined {
      const normalized = email.trim().toLowerCase();
      return Array.from(users.values()).find(
        (u) => u.email.toLowerCase() === normalized,
      );
    },
    create(input: Omit<StoredUser, "id">): StoredUser {
      // Random, never-reused IDs: auth tokens carry the user ID, so a counter
      // that restarts (e.g. after deleting the data file) would let an old
      // token sign in as whoever is given that ID next.
      const user: StoredUser = { id: `user-${randomUUID()}`, ...input };
      users.set(user.id, user);
      persist();
      return user;
    },
  },

  cart: {
    getByUserId(userId: string): CartEntry[] {
      return Array.from(cartItems.values()).filter(
        (item) => item.userId === userId
      );
    },
    getById(id: string): CartEntry | undefined {
      return cartItems.get(id);
    },
    add(userId: string, personaId: string, quantity: number): CartEntry {
      const existing = Array.from(cartItems.values()).find(
        (item) => item.userId === userId && item.personaId === personaId
      );

      if (existing) {
        existing.quantity += quantity;
        persist();
        return existing;
      }

      const entry: CartEntry = {
        id: `cart-${++counters.cartItem}`,
        userId,
        personaId,
        quantity,
      };
      cartItems.set(entry.id, entry);
      persist();
      return entry;
    },
    update(id: string, quantity: number): CartEntry | undefined {
      const item = cartItems.get(id);
      if (!item) return undefined;
      item.quantity = quantity;
      persist();
      return item;
    },
    remove(id: string): boolean {
      const removed = cartItems.delete(id);
      if (removed) persist();
      return removed;
    },
    clearForUser(userId: string): void {
      for (const [id, item] of cartItems) {
        if (item.userId === userId) {
          cartItems.delete(id);
        }
      }
      persist();
    },
  },

  favorites: {
    getByUserId(userId: string): string[] {
      return Array.from(favorites.get(userId) ?? []);
    },
    add(userId: string, personaId: string): void {
      if (!favorites.has(userId)) {
        favorites.set(userId, new Set());
      }
      favorites.get(userId)!.add(personaId);
      persist();
    },
    remove(userId: string, personaId: string): boolean {
      const set = favorites.get(userId);
      if (!set) return false;
      const removed = set.delete(personaId);
      if (removed) persist();
      return removed;
    },
    isFavorite(userId: string, personaId: string): boolean {
      return favorites.get(userId)?.has(personaId) ?? false;
    },
  },

  orders: {
    create(input: Omit<Order, "id">): Order {
      const order: Order = { id: `order-${++counters.order}`, ...input };
      orders.set(order.id, order);
      persist();
      return order;
    },
    getByUserId(userId: string): Order[] {
      return Array.from(orders.values()).filter((o) => o.userId === userId);
    },
  },
};
