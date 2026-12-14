# Text to Lattice release handoff

Text to Lattice is live. Use the [release qualification](TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md) for the operating decision and the [release register](TEXT-TO-LATTICE-RELEASE-REGISTER.json) for the evidence and approved source differences.

## Evidence to carry forward

- Safari and Brave completed the visitor journey on the same deployment in [run 729](browser-evidence/ttl-browser-20261123T143941Z-a495af12/TEXT-TO-LATTICE-BROWSER-EVIDENCE.json). Those traces cover submission, privacy and clearing on reload.
- In [release 944](https://github.com/howardhayden/folio/pull/326#issuecomment-7331303660), regular Firefox displayed a revision of a 696-word passage. Independent review confirmed all three intended edits and all 24 details on the checklist.
- [Deployment 953](https://github.com/howardhayden/folio/actions/runs/47098836097) published navigation by kind of writing alongside the reader tasks.

## Maintaining the release

Update the [documentation atlas](LATTICE-DOCUMENTATION-ATLAS.json) for changes to a technical map. Edit writer guides separately. Run `npm run docs:lattice`, `npm run docs:lattice:check` and `npm run release:lattice:verify`. Check the source comparison and the built site before protected publication. Retain only sanitized evidence. Keep passages and output out of GitHub.

An ordinary provider refusal ends one request. Investigate recurring failures against the affected route and request phase. If a privacy, consent or admission control fails, withdraw the interactive service and verify that both the API and public page are held.

[Previous handoff](https://github.com/howardhayden/folio/blob/5fcba24d67b98ac33e9697ea17336f51f7d52923/docs/text-to-lattice/DEVELOPMENT-HANDOFF.md)
