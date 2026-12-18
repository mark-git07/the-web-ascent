# The Web Ascent: interactive mountain portfolio

Build a self-contained green mountain hiking portfolio inspired by the spatial storytelling at https://joshuasworld.netlify.app/. The user explicitly chose the green mountain hiking theme. Use the original detailed hiker artwork in the introduction; do not replace it with the rejected primitive character or claim it is a rigged 3D model.

The primary screen is a real-time Three.js landscape: faceted green mountains, forest, winding tan trail, water, a camp, a cabin, a workbench, a lookout, and a summit flag. Dragging or scrolling explores the trail and reveals five chapters: Base camp, About, Projects, Beyond work, Contact. Direct chapter buttons, arrow keys, and previous/next controls provide equivalent navigation. Project landmarks open accessible detail dialogs. Day/night changes the actual scene lighting and colors. Pause and reduced-motion preferences stop ambient motion; chapter selection remains usable. A readable HTML alternative remains available if WebGL fails.

Use warm forest greens, mint sky, orange accents, white panels, generous typography, and restrained controls. Desktop leaves room for an editorial introduction beside the landscape; mobile stacks the story above the world and keeps chapter navigation reachable. All content uses editable, clearly identified sample portfolio data. Do not invent personal achievements, email addresses, employers, or external links.

Implementation choice: a new standalone static app in mountain-world, with vendored Three.js 0.187.0 and no runtime CDN dependency. Existing portfolio and artwork remain separate. Publish a new owner-private Site after verification. Do not change its audience.

Acceptance: the full landscape visibly renders; drag, wheel, chapter buttons and keyboard navigation work; project dialogs close via Escape and restore focus; day/night is visible; mobile fits without horizontal scrolling; reduced motion is respected; no invented contact destination; tests and syntax checks pass; private publication is confirmed or a concrete blocker is reported.
