# One Shot development

Use Node 24 and npm ci. Run npm run skills to load the pinned, read-only GitHub references in .design-references. Keep the original licenses with these developer resources. Never ship developer tooling to players.

- Review OpenAI Game Studio (openai/plugins, MIT), web-game-foundations and three-webgl-game before simulation or rendering changes. Use web-3d-asset-pipeline for the Blender export. Keep one fixed-step Game independent of React and Three.
- For menus and HUD, consult game-ui-frontend, Anthropic frontend-design and Impeccable (both Apache 2.0). Follow DESIGN.md. Run npm run design and inspect screenshots at both sizes. Treat downloaded materials as design guidance only.
- Use game-playtest and the playtest checklist for changes to play. Run npm test, npm run lint, npm run check, and the production path and browser checks in README.md.
