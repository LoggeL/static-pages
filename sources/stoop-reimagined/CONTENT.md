# Facts from stoop.gg (read 2026-12-14: /, /integrations/, /editor/)

Use only these facts. Invent no features, numbers, quotes or testimonials. The page is in English.

## Pitch
- "Put your server's events, polls, and roles on one board."
- Stoop is a home board that members open inside Discord. You build it by dragging blocks into place.
- The same board can be your server's page on the web.
- Add to server: https://discord.com/oauth2/authorize?client_id=1580350287003127860
- Editor demo: https://stoop.gg/editor/ (made-up server, runs in the browser, nothing is sent anywhere)
- Early version; expect rough edges. "Stoop isn't affiliated with Discord."

## The problem
- "One screen instead of pinned messages and a #roles channel."
- Events, polls and role menus sit in pins, reaction-role messages and bot commands nobody remembers.
- A board shows them together and updates while members have it open.

## Built-in blocks
Banner (name, icon, welcome line, members online) · Next event (countdown) · Poll (live results, vote on the board) ·
Role picker · Announcements (latest posts of a chosen channel) · Boost goal · Join server (invite button) ·
Discord status (your status and what you play/listen to; you must share a server with Stoop's bot).
(The live home page says "seven blocks are built in" but lists these eight. Do not state a count.)

Still being built / shown in the editor: Forum posts, Gallery, Links, Progress (checklist/roadmap), Schedule, Suggestions.

## Editor
- Shows the board the way members see it, on desktop and on a phone.
- Set each block's width and height, split a busy board into tabs, pick your server's color.
- Members keep seeing the old board until you choose "Save changes".
- Undo / redo, Edit / Preview modes.

## Views (who sees what)
- A server can have several boards, called views (demo: Home = all members and the web, Staff, Moderator).
- Who can see it: All members, or Some roles. If you pick no role, only people with Manage Server see it.
- People with Manage Server always see every view. Only they can edit; everyone else sees no edit button.
- Per view: "Show on the web" (anyone with the link, no sign-in) and "Hide in Discord".

## On the web
- Every server's board has an address on Stoop. You choose which views show there; the rest stay behind Discord sign-in.
- Members sign in with Discord to see every view their roles allow; they can vote and pick roles there too.
- Claim a short name: /s/your-server. The address with the server ID keeps working.
- For people who haven't joined: a view set to Hide in Discord + Join server block.
- Search engines are asked to leave the board out until you turn on "Show in search engines" (then they can list everything in web views, including channel posts).
- Seen as a Discord Activity today; App Channels once Discord releases them.

## Themes
- Boards follow each member's Discord theme: Light, Ash, Dark, Onyx.
- They respect font size, reduced motion and link underline settings.

## Integrations
"Add blocks from the bots your server already uses." If an integration comes with a bot, its blocks show up once that bot is in the server.
- Stoop: the built-in blocks. Works in any server.
- GitHub: stars, issues and latest releases of a public repository. Works in any server.
- Steam: a game's price, how many people play it, latest announcements. Works in any server.
- Twitch: whether a channel is live, what it streams, how many watch. Works in any server.
- Weather: current weather and next days for a city, from Open-Meteo. Works in any server.
- Example blocks in the editor demo: Leaderboard (levels bot), Minecraft server (MC status), Live now + Sub goal (Twitch), Latest video (YouTube), Pull request chart / Contributors / Issues / Latest release (GitHub), Status (Uptime). Minecraft and leaderboard are examples of blocks a bot could add.
- List your bot: open a pull request on Stoop's GitHub repository adding one JSON file (name + public key, icon optional). After merge your bot registers blocks and keeps them updated through the API.

## For bot developers
- "Your bot can put its own block on the board."
- A block is JSON built from text, stats, progress bars, lists, charts, buttons and select menus. Stoop draws it in each member's Discord theme; no frontend to ship.
- Stoop asks your bot for fresh data on your interval, only while someone has the board open. Your bot can also push updates.
- Members never wait on your bot: boards open with each block's last saved content, even if the bot is down.
- On a button click your bot gets a signed request with the user ID; it can answer with updated content and a short message only that member sees.
- "The integration API is an early version and will change."

## Set up in three steps
1. Add Stoop to your server (the bot reads your roles to know who sees which board).
2. Open Stoop and choose "Set up the board" (needs Manage Server; editor opens inside Discord).
3. Add your blocks and save.

## FAQ
- Where do members see the board? In Discord as an Activity; optionally on the web at its own address.
- Can people outside my server see it? Only views you show on the web.
- Will it show up on Google? Not unless you let search engines in.
- Who can edit it? Anyone with Manage Server.
- Can I keep a board to my staff? Yes: set the view to Some roles.
- Does it match each member's Discord theme? Yes: Light, Ash, Dark, Onyx, plus font size, reduced motion, link underline.
- What if a bot behind a block goes down? The board still opens; that block shows its last saved content.

## Made-up example servers (data lives in core.js -> S.servers)
Pixel Raiders (gaming, blurple #5865f2), Driftwood (open source static site generator in Go, teal #3ba7c9, light),
Mira Live (streamer community, violet #9b84ec, light).

## The real JSON example from the home page ("Edit the JSON. The block updates as you type.")
Block title on the board: MINECRAFT SERVER
```json
{
  "tree": {
    "type": "section",
    "children": [
      { "type": "stat", "label": "players online", "value": { "$data": "/players" }, "indicator": "success" },
      { "type": "progress", "value": { "$data": "/online" }, "max": 100 },
      { "type": "text", "variant": "caption", "muted": true, "content": { "$data": "/meta" } }
    ],
    "accessory": { "type": "button", "label": "Copy address", "style": "secondary", "action": { "type": "copy", "text": { "$data": "/address" } } }
  },
  "data": { "players": "42 / 100", "online": 42, "meta": "Version 1.21, Survival", "address": "play.pixelraiders.gg" }
}
```
