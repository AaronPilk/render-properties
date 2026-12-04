// Public client settings for the isolated rebuild preview only. This key is designed for browser use.
// Never place a secret or service-role key here. Production uses deployment-specific configuration.
export const previewConfig = {
  hostname: "render-properties-rebuild.aaron-9c3.workers.dev",
  url: "https://xdunqjoddcoygamyuhbt.supabase.co",
  publishableKey: "sb_publishable_TWmISNWl7qVObSzZAU37Kg_0wAxu1co",
} as const
