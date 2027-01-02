# contract

What TypeScript needs to know of the rules in `crates/core`: content types,
field names, limits, address rules and the base host, error codes, languages,
time zones, the price and the lengths of the offer.

`index.ts` is generated; never edit it. The generator is
`crates/core/src/contract.rs`. After a change in `core`, run `pnpm contract` and
commit the file. `pnpm check` fails while it is old.

Used by: `apps/web`, `scripts`. Values only, no code of its own.
