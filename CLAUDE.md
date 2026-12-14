# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

`@vtabary/artnet` is a TypeScript library (ESM, Node >= 22) to send and receive Art-Net messages: DMX output with throttling and refresh, poll replies, and building/reading the Art-Net 4 packets. It is published on npm and GitHub Packages.

## Commands

- `npm test`: runs the Jest tests (`npx jest lib/packet.test.ts` for one file)
- `npm run test:coverage`: runs the tests with the coverage report (`coverage/`, ignored by git)
- `npm run typecheck`: checks the sources and the tests
- `npx tsc -p tsconfig.json --noEmit`: checks the tests with the stricter options used by VSCode (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), which `npm run typecheck` does not apply to the tests. Run it too.
- `npm run format:check`: Prettier check, `npx prettier --write lib` to format
- `npm run build`: compiles to `dist/`
- `npx commitlint < message.txt`: checks a commit message before giving it

Before giving a change, run the tests, both typechecks and the format check: the CI (`.github/workflows/build.yml`) runs them on Node 22 and 24.

## Architecture

- `lib/index.ts`: the public API. Everything exported from it is part of the API, the other files are internal (`package.json` only exports `.`).
- `lib/artnet.ts`: `ArtNet`, the high level class. Orchestrates the options, the events (`dmx`, `message`, `error`), the poll replies, `sync()`, `set()` and `trigger()`.
  - `lib/dmx-sender.ts`: the DMX state of each universe, the 25ms throttling, the periodic refresh and the sequence number
  - `lib/artnet-arguments.ts`: reads the positional and object forms of `set()` and `trigger()`
  - `lib/poll-replies.ts`: builds the ArtPollReply packets (receiving interface, ports, Targeted Mode, NodeReport)
- `lib/artnet-socket.ts`: `ArtNetSocket`, the low level UDP socket. `host` is only the default destination: the received messages are never filtered by it.
- `lib/packet.ts`: `buildPacket()` / `parsePacket()`, the opcode table, and the validation of the received packets (header, minimal length, data lengths). Short packets are padded with zeros before being read, their real length is given to `parseContent()`.
- `lib/packets/*.ts`: one file per packet type, exporting its interface, `buildContent()` and `parseContent()`, and `getRequiredLength()` when a count field defines its length. `errors.ts` holds the parsing errors: `NotArtNetPacketError` and `NotImplementedPacketError` are ignored silently by the socket, `MalformedPacketError` is emitted on the `error` event.
- `lib/test-utils/`: test helpers (socket mock, packet fixtures), excluded from the build by `tsconfig.build.json`.

## Behaviors to keep

- The `error` events are only emitted when a listener is registered, so that an unhandled `error` event does not crash the process. Never let a promise of a background task (timer, socket handler) end as an unhandled rejection: catch it and emit it on `error`.
- ArtPollReply must never be broadcast (Art-Net 4): the replies are unicast to the sender of the poll, after a random delay (`pollReplyDelay`), and cancelled by `close()`.
- Each received packet type must accept the shorter packets of the previous protocol versions (missing fields read as 0).

## Art-Net specification

Check the packet layouts and the protocol rules in the Art-Net 4 specification, not from memory: https://art-net.org.uk/downloads/art-net.pdf. The PDF can't be read by WebFetch: download it and extract its text with `pdftotext -layout`. Each packet module and its test must follow the field tables of the specification.

## Tests

- The tests mock `node:dgram` (`jest.mock("node:dgram")` and `useMockSocket()` from `lib/test-utils/mock-socket.ts`) and use the fake timers.
- Every new packet type is added to `MESSAGES` in `lib/test-utils/packet-fixtures.ts`: it is then covered by the build/parse round trip and truncation tests.
- A packet test checks the offsets of the fields against the specification table, not only the round trip.
- For a bug fix, check that the new test fails without the fix.
- The README coverage badge needs no external service: on each push on master, the `coverage` job of `build.yml` writes the line coverage in a shields.io endpoint JSON (`coverage.json`) and force pushes it alone on the orphan `badges` branch. Never merge or delete this branch.

## Commit messages and releases

- release-please builds the version and the `CHANGELOG.md` from the commit messages.
- commitlint (`@commitlint/config-conventional`) checks them in the CI: the allowed types are `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style` and `test`; the header and each line of the body have 100 characters at most.
- Several changes in one commit: the first line is the main change, the other conventional lines are written at the bottom of the message, each separated by a blank line.
- A breaking change is written `feat!:` or `fix!:`, with a `BREAKING CHANGE:` footer, and releases a major version. Ask before making one: a breaking change of an API that was never released, or of a feature that could not work, can be released as a `fix:` with an explanation in the body.

## Conventions

- For each code change, provide me an appropriated commit message
- Commit messages follow Conventional Commits with scopes, e.g. `feat: ...`, `fix: ...`, `feat!: ...` for a breaking change. One commit can hold several of these lines.
- All files should redacted to improve readability. Try to create files with 300 lines maximum, except for test files.
- For files with functions, create an associated test file
- Don't commit any change automatically
- When I ask a question, just respond without changing code. I just want an explanation.
- Systematically add a return value type to the function or methods, except for `describe` and `it` functions in test files
- All typescript types and interfaces must begin with a "I". Example: IMyType, IMyInterface
- All "global" constants, `const` outside any function or method, must be named with underscores and uppercase
- For each notable change in the project (architecture, decision, ...), update the CLAUDE.md file along the code changes, without commiting it, to keep track of the project history and conventions.
- Update the README file as soon as a change could concern it like changes on public API, behavior, ...
