import catalog from "./models.json";

/**
 * Typed view of models.json, the one place the site's model lineup lives.
 * scripts/sync-models.mjs rewrites the JSON when Nebius adds or retires a model.
 */
export type SiteModel = {
  id: string;
  name: string;
  /** Docs table: what the model is good at. */
  bestFor: string;
  /** Landing page: short line under the name. */
  note?: string;
  /** Where the landing card and banner link to. */
  href?: string;
  context: string;
  vision: boolean;
};

export type Vendor = { label: string; logo: string | null };

const vendors: Record<string, Vendor> = catalog.vendors;

export const siteModels: SiteModel[] = catalog.models;

export const defaultModelId: string = catalog.defaultModelId;

export const endpointsUrl = "https://tokenfactory.nebius.com/endpoints";

export function playgroundUrl(id: string): string {
  return `https://tokenfactory.nebius.com/playground?models=${id}`;
}

export function vendorOf(id: string): Vendor {
  const key = id.split("/")[0] ?? id;
  return vendors[key] ?? { label: key, logo: null };
}

export function logoOf(id: string): string | null {
  return vendorOf(id).logo;
}

function findModel(id: string | null | undefined): SiteModel | undefined {
  return id ? siteModels.find((m) => m.id === id) : undefined;
}

/** The model the launch banner announces, or undefined to hide the banner. */
export const bannerModel = findModel(catalog.banner?.modelId);

/** Landing-page cards, in order. */
export const highlightModels: SiteModel[] = catalog.highlights
  .map((id) => findModel(id))
  .filter((m): m is SiteModel => Boolean(m));
