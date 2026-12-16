import { metaData } from './data';

export function buildAgentPrompt(siteOrigin?: string): string {
  const origin = (siteOrigin || 'https://k3th3r.github.io/exact-ui-sdk').replace(
    /\/+$/,
    '',
  );
  return `You are building an Expo Exact (.contract) interface using ${metaData.packageName} (v${metaData.version}, UI SDK ${metaData.upstreamVersion}).

1. Install the package:
   npm install ${metaData.packageName}

2. Read the machine-readable documentation index before writing Contract code:
   - Master index: ${origin}/llms.txt
   - Components: ${origin}/docs/components/llms.txt
   - Core behaviors & recipes: ${origin}/docs/core/llms.txt
   - Guides: ${origin}/docs/guides/llms.txt
   - Any individual doc page is available as raw Markdown by appending .md to its URL.

3. Contract rules to follow strictly:
   - Import components/shapes/helpers using \`use ... from "${metaData.packageName}"\` or subpath \`use ... from "${metaData.packageName}/<module>"\`.
   - State is caller-controlled by default (pass explicit state + \`on...\` actions and unique \`id\` props); use \`Uncontrolled*\` variants where exported.
   - Follow Exact's edge contrast rule: edge every typed-into or toggled control in \`-exact-system-gray\` (≥3:1 contrast in both schemes), and reserve \`-exact-separator\` for dividers and panel/popup frames.
   - Check each component's Parity Gaps section before relying on web-only DOM features (e.g. native \`<form>\`, CSS custom properties, or portals).`;
}
