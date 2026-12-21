import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "~/lib/api";
import { personaFilterSchema, type Persona } from "@acme/shared";
import { ErrorMessage } from "~/components/ErrorMessage";
import { PersonaCard } from "~/components/PersonaCard";
import { SearchBar } from "~/components/SearchBar";
import { FilterPanel } from "~/components/FilterPanel";

export interface SearchParams {
  q?: string;
  specialty?: string;
  tier?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
}

// Check each URL filter against the API's own rules and drop any that fail
// (e.g. an old or hand-edited link with minPrice=abc), so a bad value is
// ignored instead of making the whole search fail or match nothing.
function validateSearch(search: Record<string, unknown>): SearchParams {
  const shape = personaFilterSchema.shape;
  // Every key gets set, to undefined when invalid: the router merges this
  // over the raw URL params, so a key left out would keep its raw value.
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(shape) as (keyof typeof shape)[]) {
    result[key] = undefined;
    const raw = search[key];
    if (raw === undefined || raw === "") continue;
    // The router parses values like JSON (?q=123 arrives as a number), but
    // every filter is text in the URL.
    const text = typeof raw === "number" || typeof raw === "boolean" ? String(raw) : raw;
    const parsed = shape[key].safeParse(text);
    if (parsed.success) result[key] = parsed.data;
  }
  return result as SearchParams;
}

export const Route = createFileRoute("/")({
  validateSearch,
  component: BrowsePage,
});

function BrowsePage() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const queryString = new URLSearchParams();
  if (search.q) queryString.set("q", search.q);
  if (search.specialty) queryString.set("specialty", search.specialty);
  if (search.tier) queryString.set("tier", search.tier);
  // A price of 0 is a real filter, so test for undefined rather than truthiness.
  if (search.minPrice !== undefined) queryString.set("minPrice", String(search.minPrice));
  if (search.maxPrice !== undefined) queryString.set("maxPrice", String(search.maxPrice));
  if (search.sort) queryString.set("sort", search.sort);

  const {
    data,
    isLoading,
    isPlaceholderData,
    error,
    refetch,
  } = useQuery({
    queryKey: ["personas", search],
    queryFn: () => {
      const qs = queryString.toString();
      return api.get<Persona[]>(`/personas${qs ? `?${qs}` : ""}`);
    },
    // Keep showing the current results while a new filter loads, instead of
    // replacing them with skeletons on every change.
    placeholderData: keepPreviousData,
  });
  const personas = data ?? [];

  const updateSearch = (updates: Partial<SearchParams>) => {
    navigate({
      to: "/",
      search: (prev: SearchParams) => {
        const next = { ...prev, ...updates };
        for (const key of Object.keys(next) as (keyof SearchParams)[]) {
          if (next[key] === undefined || next[key] === "") {
            delete next[key];
          }
        }
        return next;
      },
    });
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Discover Agentic Personas
        </h1>
        <p className="text-gray-600">
          Find the perfect AI agent for your team. Browse our curated collection
          of specialized personas.
        </p>
      </div>

      <SearchBar
        value={search.q ?? ""}
        onChange={(q) => updateSearch({ q: q || undefined })}
      />

      <div className="mt-6 flex flex-col lg:flex-row gap-8">
        <FilterPanel
          specialty={search.specialty}
          tier={search.tier}
          sort={search.sort}
          onSpecialtyChange={(specialty) => updateSearch({ specialty })}
          onTierChange={(tier) => updateSearch({ tier })}
          onSortChange={(sort) => updateSearch({ sort })}
        />

        <div className="flex-1">
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-white rounded-xl border border-gray-200 p-6 animate-pulse"
                >
                  <div className="w-16 h-16 bg-gray-200 rounded-full mb-4" />
                  <div className="h-5 bg-gray-200 rounded w-3/4 mb-2" />
                  <div className="h-4 bg-gray-200 rounded w-full mb-4" />
                  <div className="h-4 bg-gray-200 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : error && !data ? (
            <ErrorMessage
              title="Couldn't load personas"
              error={error}
              onRetry={() => refetch()}
            />
          ) : personas.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-gray-500 text-lg">
                No personas found matching your criteria.
              </p>
              <button
                onClick={() => navigate({ to: "/", search: {} })}
                className="mt-4 text-indigo-600 hover:text-indigo-700 font-medium"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div
              aria-busy={isPlaceholderData}
              className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 transition-opacity ${
                isPlaceholderData ? "opacity-50" : ""
              }`}
            >
              {personas.map((persona) => (
                <PersonaCard key={persona.id} persona={persona} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
