/** A row of public.sources (0004_schemes.sql). */
export interface SourceRow {
  id: string;
  name: string;
  base_url: string;
  access_method: "api" | "feed" | "html" | "manual";
  licence: string;
  crawl_policy: string | null;
  adapter_key: string;
  is_enabled: boolean;
  last_success_at: string | null;
}

/**
 * A scheme in the scheme table's own field names, which is what
 * public.approve_change_signal reads from change_signals.detail.proposed.
 */
export interface NormalisedScheme {
  external_id: string;
  slug: string;
  title: string;
  status: "open" | "soon" | "changed" | "shut";
  state: string; // 'central' or an ISO 3166-2:IN code
  category: string | null;
  fields: Record<string, unknown>;
  source_name: string;
  source_url: string;
  licence: string;
  fetched_at: string;
  /** The source's own wording, for the reviewer only: compared for changes, never proposed for publication. */
  source_text?: string;
}

/** A PIB-style item: raises review priority, never creates a scheme (TDD §8.3). */
export interface SignalItem {
  external_id: string;
  title: string;
  url: string;
  published_at: string | null;
}

/** What every record is stamped with, taken from the sources row. */
export interface RecordMeta {
  source_name: string;
  licence: string;
  fetched_at: string;
}

export interface FetchContext {
  source: SourceRow;
  fixtures: boolean;
  fetchText(url: string): Promise<string>;
  readFixture(name: string): Promise<string>;
}

export interface Parsed<T> {
  records: T[];
  errors: string[];
}

interface AdapterBase {
  key: string;
  fetch(ctx: FetchContext): Promise<string>;
}
export interface CatalogueAdapter extends AdapterBase {
  kind: "catalogue";
  /** A few pages chosen by hand: every one goes to review, whatever its women-relevance score. */
  handPicked?: true;
  parse(body: string, meta: RecordMeta): Parsed<NormalisedScheme>;
}
export interface SignalAdapter extends AdapterBase {
  kind: "signal";
  parse(body: string, meta: RecordMeta): Parsed<SignalItem>;
}
export type SourceAdapter = CatalogueAdapter | SignalAdapter;
