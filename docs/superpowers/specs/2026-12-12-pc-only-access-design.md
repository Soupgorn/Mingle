# PC-only Website Access Design

## Intent

Allow use of mingle on desktop PCs and show a clear notice instead of the app on phones and tablets, including tablets in landscape. The redesign's existing desktop lobby stays intact.

## Approaches

- **Narrow viewport CSS gate:** small screens see a notice, but large tablets can still use the site. This does not meet the selected requirement.
- **Browser capability and platform gate (selected):** use a small client-side check for common phone and tablet platforms, including iPadOS desktop mode, then hide the app behind the notice. This blocks tablets at any orientation while allowing desktop PCs, including touch-screen PCs.

## Scope and constraints

- Apply the gate around all app routes in the root layout.
- Keep the notice accessible and explain that a desktop PC is required.
- Render a short checking state until the client can classify the device; do not expose the app or guess during server rendering.
- Treat the gate as a user-experience restriction, not a security boundary. Existing API access rules remain unchanged.
- No tests, Cloudflare changes, deployments, migrations, or pushes.

## Acceptance

- Desktop PC browser continues to show the requested page.
- Phone and tablet browsers show only the desktop-required notice, including iPad landscape and iPadOS desktop mode.
- Switching the viewport does not leave the app interactive behind the notice.
