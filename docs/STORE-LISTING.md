# Store listing draft

Name: Oasis

Short description: A local-first new-tab dashboard and bookmark library with spaces, notes, search and optional widgets.

Category: Productivity.

## Description

Make your new tab a useful place to return to. Oasis brings a quiet dashboard and an organized bookmark library together, with your saved content on your device.

Save pages from the toolbar, page/link context menu or a keyboard shortcut. Organize them with nested folders, colored tags, favorites and plain-text notes. Drag bookmarks into folders, arrange a manual order or review a copy/move to another space. Local statistics summarize your Library without adding tracking. Switch independent spaces for work, learning or personal projects. Find resources with typo-tolerant search, quoted phrases and folder, tag and domain filters. Save named search queries as custom smart collections, and review existing tag suggestions based on your other bookmarks from the same website. Both work offline. Smart collections surface recent additions and bookmarks that need organizing. Optional open counting adds recently and frequently opened collections.

Choose a light, dark or system theme, custom colors and offline illustrated backgrounds, or upload your own albums. Add your own daily quotes. Use Next to try another background or quote without rating it. Like or dislike backgrounds and quotes to adjust local rotation, optionally mix albums, and review or clear choices in Content preferences. Related content uses the same album or quote author; no external recommendation service is used. Arrange, hide or widen Home sections separately in each space. Keep the default Home minimal or enable a daily focus, world clocks, countdowns, scratchpad notes, local task lists, a focus timer and optional weather. Notes and task lists start hidden and offer plain-text downloads.

Import and export browser bookmark HTML, or use Oasis JSON to preserve bookmark notes and tags. Complete space backups include active content, notes, tasks, media and settings and restore into a new space. Personal albums and quote collections also have their own archives. Routine bookmark, note and task removals offer Undo and local Trash. Data stays in this browser profile; there is no account, cloud sync or automatic cross-device backup.

Toolbar capture can optionally read the current page’s description and cache small same-website icons/previews after you grant access and review them. No third-party lookup runs. Weather is optional and sends city searches and selected coordinates to Open-Meteo only after you enable it and grant access. Submitted web searches go to the search provider you choose. No analytics, ads or browsing-history permission.

## Privacy dashboard draft

Single purpose: Save, organize and access personal bookmarks from a customizable new-tab workspace.

Permission justifications:

- activeTab: prefill the explicit quick-capture form with the selected page’s title and URL.
- contextMenus: show user-invoked page and link capture actions.
- unlimitedStorage: keep the local library from being cleared by the browser when the disk is nearly full. It is the only copy; nothing is sent anywhere.
- favicon (Chrome and Edge): show the browser's cached site icon next to saved links. Icons come from the browser's local cache; no site is contacted.
- Optional tabs: read a current-window snapshot only after an explicit session-saving action, with review before local bookmark creation and an in-app revoke control.
- Optional scripting: read page details only through an explicit toolbar-capture action and temporary activeTab access. Same-origin raster copies are saved locally; access can be revoked in capture or browser settings.
- Optional HTTP(S) host declarations: enable narrow runtime requests for the sites selected in explicit link checks. Requests use HEAD without cookies/referrer or redirects; no all-sites runtime request or background crawl is used. Grants can be revoked, and check results are temporary. The same declaration lets the user grant zenquotes.io for the optional quote of the day.
- Optional host permissions for api.open-meteo.com and geocoding-api.open-meteo.com: user-enabled city search and weather forecasts. Core features do not need those hosts.
- New-tab override: display the user’s local dashboard and bookmark access.

Remote code: none. Scripts, styles and illustrated starter images are packaged. Weather responses are data, not executable code.

Data handling: local bookmark content, notes and optional Oasis open counts are stored in the browser profile. Optional page-detail reads fetch small same-origin images without cookies or referrer, and can keep a local text copy of the page when the user opts in. Explicit link checks send selected URLs to their sites without cookies/referrer and retain results only in the open dialog. Optional weather transmits city queries/selected coordinates to Open-Meteo. The optional picture of the day requests Wikipedia's featured feed and Wikimedia images; the optional quote of the day requests ZenQuotes. Each asks for today's item once a day per space, again after a failure, sends no cookies or referrer, and stores only that item; the picture itself loads when Home opens and stays in the browser's cache. Explicit web searches and link navigation go to their chosen destinations. Do not claim that Oasis never makes network requests. Review the actual dashboard categories against this behavior before submitting; do not treat local storage as developer collection.

Public project links: [privacy policy](https://github.com/AkosKappel/Oasis/blob/main/PRIVACY.md), [support](https://github.com/AkosKappel/Oasis/issues), [source](https://github.com/AkosKappel/Oasis). The owner must review these in store forms and supply publisher identity/contact, markets and distribution visibility. No placeholder URLs are included in the manifest.
