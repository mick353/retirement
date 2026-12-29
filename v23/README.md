# Detailed workbench

Edit the sources here. The release build generates public/deep-model.html for both hosts.

- shell.html lists classic script, style and markup fragments in evaluation order.
- engine/ holds calculation functions. ledger.ts runs the age-band model. planning-rules.ts calls the shared browser engine for caps, tax and birthday-based draw rates.
- pages/ contains the grouped renderers. ui/ handles shared controls, charts, navigation and the adviser.
- state/ covers saved plans, handoffs, defaults and import/export.
- styles/ and markup/ supply the page layout and controls.

Run the engine build before tools/build-workbench.mjs. The assembler resolves numeric form defaults from the compiled engine, strictly type-checks all nine engine modules against retirement-core.ts and parses individual and assembled scripts. Existing classic-script globals and inline handlers share scope. Keep startup last in the main script. The other workbench sources still rely on runtime tests for behaviour.

Use node --test tests/v23-scenario-matrix.test.mjs for focused checks after rebuilding. The repository validation also exercises the generated page, including the integration between the workbench and Command Centre. Preserve V23 model and saved-plan identifiers when changing packaging alone.
