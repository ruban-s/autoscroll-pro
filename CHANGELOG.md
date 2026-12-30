# Changelog

All notable changes to AutoScroll Pro are documented here.

## [Unreleased]

### Changed

- **Auto-advance works beyond manga sites.** The next link was only looked for on
  pages detected as manga, and only if it said "next chapter". It is now found on
  any page, from chapter wording in eight languages, `rel="next"`, a plain "Next"
  label, a next icon or image, page numbers, or a button that carries a URL. With auto-advance on, this includes the next
  post on blogs and the next page of listings.

### Fixed

- Auto-advance missed next links that the page added after loading. The link is
  now looked up when the scroll ends.
- Auto-advance ignored `http://` next links on `https://` pages of the same site.
  They now open over `https://`.
- The scroll timer running out no longer opens the next chapter.
- Auto-advance skipped chapters that had been read before. A finished page was
  saved at its bottom, so it reopened there and counted as finished again. It is
  now saved at its start.
- Auto-advance no longer skips pages that open at their end, such as short pages
  or any page when scrolling up.

## [0.4.0] - 2026-12-08

### Changed

- **The slowest speeds are much slower.** Speed 1 scrolled about 30 px/s, too
  fast for text-dense pages, because the speed curve sat on a fixed 0.5
  px-per-frame floor that made speeds 1 to 10 feel the same. The floor is now
  0.05 px, so speed 1 scrolls about 3 px/s and speed 5 about 7.5 px/s. Speed 100
  is unchanged; mid-range speeds are a little slower (30 drops from about 189 to
  165 px/s).

### Fixed

- **Every page logged a storage error.** The content script imported the module
  that defines the background's `storage.session` items, and WXT reads each item
  as soon as it is defined. Content scripts cannot reach `storage.session`, so
  every page load logged `"browser.storage.session" is undefined` on Firefox and
  `Access to storage is not allowed from this context.` on Chrome, three times.
  Those items now live in a background-only module.

## [0.3.1] - 2026-09-11

### Fixed

- **Auto-advance dropped the next chapter if the browser evicted the service
  worker mid-navigation.** The pending tab, its content type and its next-chapter
  URL lived in module-level `Map`s, which an MV3 worker loses the moment it is
  evicted, so `tabs.onUpdated` woke to an empty set and the new page never
  started scrolling. All three now live in `storage.session`.
- **Resume positions were never saved.** They were written to `storage.sync`,
  where 50 full URLs overflow the 8KB per-item quota; every write rejected, and
  the rejection was discarded. They are stored locally now, and a failed write
  is reported instead of swallowed.
- **Resume did nothing on reader and app-shell layouts.** The position was read
  from `document.scrollingElement` and restored with `window.scrollTo`, but on a
  page whose document does not scroll that saves and restores a permanent zero.
  Both ends now use the element the engine actually scrolls.
- **The floating widget froze in step mode.** `startStepMode()` never emitted
  state, so the progress ring and the play glyph stopped updating between start
  and stop.
- **The Shortcuts page showed the defaults rather than the real bindings.** It
  rendered a cached copy from storage, so a shortcut rebound in the browser's
  own editor still displayed as `Alt+S`. It now reads `commands.getAll()`.
- **Badge writes could take down a message handler on Firefox for Android**,
  which exposes `action` without badge support. They are guarded.

### Changed

- `strict_min_version` is now `115.0`, the first Firefox with
  `storage.session`. Firefox 109 to 114 are no longer supported.

### Removed

- The unused `profile:getForSite` and `profile:save` message handlers, and the
  `customShortcuts` storage item that nothing wrote to.

## [0.3.0] - 2026-09-10

### Added

- **Firefox for Android support.** `browser_specific_settings.gecko_android` is
  now declared, without which the add-on is desktop-only.
- **Floating on-page controls.** A draggable play/pause, speed and progress
  widget that remembers its position. Off by default; enable it in the popup or
  options. This is the only usable control surface on Android, which supports
  neither keyboard shortcuts nor context menus.
- **Loop to top.** Return to the start and keep scrolling instead of stopping at
  the end.
- **Space to pause and resume.** Only claimed while scrolling, and never while
  typing in an input, textarea, select, or contenteditable.
- **Pick scroll area.** When detection picks the wrong element, choose the
  scrolling area by hand from the popup. The choice is saved per site and takes
  precedence over detection.
- **Per-site speed memory.** A speed set by hand is remembered for that hostname
  and restored on the next visit, and it outranks the content-type speed zone
  the background pushes on load. Zones themselves are never remembered, so
  editing a zone later still applies everywhere it has not been overridden.

### Fixed

- **The background script crashed on Firefox for Android.** `browser.commands`
  and `browser.contextMenus` are both unimplemented there, and
  `browser.commands.onCommand.addListener` ran at top level, so the whole
  background script died with it, taking the badge and auto-advance along.
  Both are now feature-detected.

### Changed

- Context menu and keyboard command handlers share one implementation instead of
  duplicating the toggle, speed-zone and nudge logic.

## [0.2.1] - 2026-09-10

### Fixed

- **Auto-scroll did nothing on most blogs and manga/manhwa readers.** The
  detectors returned content selectors (`article`, `.reader-area`) as scroll
  containers. Those elements have no overflow, so `scrollTop` writes were a
  no-op and `isAtEnd()` returned true on the first frame, stopping the engine
  immediately. `pickScrollTarget()` now validates that a candidate has real
  overflow room and an `auto`/`scroll`/`overlay` overflow, climbs to the
  nearest scrollable ancestor, and falls back to the document.
- **Pages that scroll inside a panel rather than the window** (web apps,
  dashboards, app-shell layouts) now work. When the document itself does not
  scroll, the target is resolved from whatever scrolls under the viewport
  centre via `elementsFromPoint`.
- **Sites with CSS `scroll-behavior: smooth` stuttered or barely moved.** The
  page animated every per-frame `scrollTop` write and fought the engine.
  Scrolling now uses `scrollTo({ behavior: "instant" })`.
- **Snap-scrolling pages dragged each step back.** `scroll-snap-type` is
  disabled on the target while scrolling and restored on stop.
- **The lowest speed settings could fail to move at all.** The sub-pixel
  remainder is now carried between frames, so speed 1 (0.5px/frame) advances.
- **Scrolling stopped at a false bottom on infinite-scroll and lazy-loading
  pages.** The engine now stops only after `END_GRACE_MS` at the end with no
  growth in `scrollHeight`.
- **Alt+S only started scrolling and never stopped it** once the extension had
  been idle. Toggle state lived in a background `Map` that was empty by the
  time a keyboard command woke the evicted MV3 service worker. State is now
  read back from the page via `scroll:getState`.
- **The content type badge in the popup always read "general".**
  `setContentType()` had no caller, so `ScrollState.contentType` never changed
  from its default.
- **Back/forward cache was blocked.** Scroll positions save on `pagehide`
  instead of `beforeunload`.

### Changed

- Firefox builds now use Manifest V3. The `--browser firefox` scripts were
  emitting a Manifest V2 build.
- Content detection folded into the scroller, which can now set its own content
  type and scroll container. `detector.content.ts` and `pdf.content.ts` were
  removed, leaving one content script instead of three.
- Dropped the `@webext-core/messaging` dependency, which had no importers left.
  Message passing is raw `browser.runtime.onMessage` typed by `ProtocolMap`.

### Removed

- The `scripting` and `activeTab` permissions. Chrome Web Store rejected 0.2.0
  under **Use of Permissions** because `scripting` was declared and no code
  ever called `browser.scripting.*`. `activeTab` was unused once the content
  script started sending its own `location.href` with `content:detected`, which
  the background now reads instead of `sender.tab.url`. `permissions` is now
  `["storage", "contextMenus"]`.

### Known limitations

- Chrome's built-in PDF viewer cannot be auto-scrolled. It renders inside an
  internal plugin document that content scripts cannot reach. PDF.js viewers,
  including Firefox's, work.
- Content inside a cross-origin iframe will not scroll. `allFrames` is off, so
  only the top frame runs the engine.

## [0.2.0] - 2026-06-03

### Added

- Auto-advance to the next chapter when the scroll reaches the end, with
  auto-start once the new page loads.
- Scroll profiles apply automatically on page load when the site matches.
- Detected scroll containers are forwarded from the detector to the scroll
  engine.
- Content type badge in the popup.
- Full settings export and import from the About page.

### Fixed

- Auto-advance URLs are validated as same-origin `http`/`https` before
  navigating.
- Auto-start made reliable, resume positions synced, and scroll containers
  cached per tab.
- The About page reads the version from the manifest instead of a hardcoded
  string.

## [0.1.1] - 2026-05-13

### Fixed

- Scrolling used `document.scrollingElement` for Firefox compatibility.

## [0.1.0] - 2026-04-21

Initial release.

### Added

- Smooth and step scroll modes, speed 1 to 100, and four scroll directions.
- Content type detection for PDF, manga, blog, and infinite-scroll pages, with
  a configurable speed zone per type.
- Popup with play/pause, speed slider, direction picker, and progress bar.
- Options page with scroll profiles, speed zones, and shortcut settings.
- Context menu with a toggle and speed presets, plus keyboard commands
  (`Alt+S`, `Alt+Up`, `Alt+Down`).
- Focus mode that dims the viewport outside a reading strip.
- Resume positions saved and restored per URL.
- Auto-pause on user interaction with auto-resume after 2 seconds.
- Dark mode.

[0.3.1]: https://github.com/ruban-s/autoscroll-pro/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/ruban-s/autoscroll-pro/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/ruban-s/autoscroll-pro/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/ruban-s/autoscroll-pro/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/ruban-s/autoscroll-pro/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/ruban-s/autoscroll-pro/releases/tag/v0.1.0
