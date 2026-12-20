/*
 * Plain-language messages for the database's refusals. The rules live in the
 * database (constraints, triggers, row-level security); the admin only explains
 * them. Log the code, never the data.
 */
export function dbErrorMessage(error: { code?: string; message?: string } | null): string {
  switch (error?.code) {
    case "23505":
      return "That web address (slug) is already used by another record.";
    case "23514":
    case "23502":
      return "Some details break a publishing rule. Check required fields and try again.";
    case "22007":
    case "22008": // the form checks the shape YYYY-MM-DD; only the database notices 2026-02-31
      return "One of the dates is not a real date.";
    case "42501":
      return "Your role is not allowed to make this change.";
    case "P0001": // a rule raised by a database trigger; its message is written for people
      return error.message ?? "The database refused this change.";
    default:
      return "Could not save. Try again; if it keeps happening, tell the development team.";
  }
}
