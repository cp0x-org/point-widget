# Point balances and scenarios

The original error path supplied example balances, and later updates changed
the price of a same-named row without replacing its quantity. The wallet for
the portfolio and the server's rewards account were never bound together.

| Input | Identity | Behavior |
| --- | --- | --- |
| Published observation | Wallet, provider, release and instrument ID | Display the source date. The latest successful load replaces the displayed snapshot. On failure leave the observed quantity out of totals. |
| Manual balance | Wallet and locally assigned ID | Persist separately. Only an explicit user edit changes its quantity. |
| Older browser records | Original storage and position in the old array | Preserve the originals. Show for review. An explicit action can copy a quantity as a new manual holding. |
| Valuation | Wallet, scenario ID and selected holding ID | Derive the price from FDV, allocation percentage and program supply. Renames never change balances. |
| Examples | Tests and documentation only | Never substitute example data for a missing response. |

A failed portfolio refetch excludes the previous values even if the
query cache retains them. A storage failure disables editing without
hiding remote balances. An invalid older entry is reported individually.
Review and import never overwrite either legacy source. A shared display
name is disambiguated by the instrument ID in both the editor and chart.
Editing uses plain decimal strings. Source validation remains strict.

The ended rewards integration is retired. An optional operator-provided
snapshot can publish a whitelisted set of point fields for the configured
wallet. The endpoint neither accepts a file path from a client nor returns
raw upstream data. The file must contain only information suitable for
publication. There is no authentication on the dashboard.

Changing accounts remounts the editor. Invalid or unavailable storage is
read-only until corrected. The project tests exercise failures, updates,
explicit manual confirmation, same-name collisions and account and release
isolation. The browser fixture uses the actual dashboard build.
