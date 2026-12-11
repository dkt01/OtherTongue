# Breached-password list

`breached-passwords.txt` is the list that sign-up uses to refuse a weak password ([sign-in spec](../../../docs/specs/auth.md) section 3.5). The API includes it at build time (`include_str!`), so the image needs no extra file.

## Source and licence

| Item | Value |
|---|---|
| Source | The file `Passwords/Common-Credentials/Pwdb_top-100000.txt` in the SecLists project (<https://github.com/danielmiessler/SecLists>). The 100,000 most common passwords of a public password database. |
| Version | Commit `12274c98fdebe98c7a7284914436a472ed469aed` of SecLists (the last change of this file, 2025-03-22). SHA-256 of the source file: `07f876a616f08fb2cc5c3e0ce04e4a6d1123380580472b0997baebc4e8226977`. |
| Licence | MIT, copyright (c) 2018 Daniel Miessler. The text is in [`NOTICE.txt`](NOTICE.txt), and the API image carries it. |
| Chosen by | The human, question S2 of the sign-in spec (bead OtherTongue-uei.74): a public list of the most common passwords with a permissive licence. |
| Licence check | `legal-privacy` checks the licence before this file is merged. |

The list holds passwords, not accounts or people. The build script drops an entry that looks like an email address. It also drops a hash fragment, and an entry that is not valid UTF-8 after it decodes `$HEX[..]`. A few entries hold a domain name such as `@hotmail.com`, because people use those as passwords. Every entry is a password that many people have used.

## Format

One entry on each line. Each entry has 12 code points or more, and is in lowercase NFKC form. Shorter entries cannot match, because a password has 12 code points or more ([sign-in spec](../../../docs/specs/auth.md) section 3.2, rule 3). The file is sorted and has no duplicate. A test in `src/auth/password.rs` checks the form of each entry.

The API checks `NFKC(lowercase(NFKC(password)))` against the list. A password in any case, or in a full-width form, matches.

## Rebuild

Download the source file at the commit above. Check that its SHA-256 is the one in the table. Then run:

```bash
node apps/api/data/build-breached-passwords.mjs Pwdb_top-100000.txt
```

To use a newer version of the source, change the commit, the SHA-256 and the licence line in this file, and in `NOTICE.txt`, in the same change.

Then ask `legal-privacy` to check them.
