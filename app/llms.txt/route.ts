import { siteConfig } from "../../config/site";
import { llmsResponse } from "../../lib/llms";

/** Built once per deployment: the demo list only changes with a release. */
export const dynamic = "force-static";

export function GET(): Response {
  return llmsResponse(siteConfig.url);
}
