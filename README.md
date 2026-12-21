<div align="center">

# Discord-Bot

**400+ commands for running a Discord community**

Manage tickets, automate moderation, host giveaways, and play music with one bot.

[![Version](https://img.shields.io/github/package-json/v/CorwinDev/Discord-Bot?style=flat-square&color=5865F2)](package.json)
[![discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?style=flat-square&logo=discord&logoColor=white)](https://github.com/discordjs/discord.js)
[![License](https://img.shields.io/badge/license-MIT-16826C?style=flat-square)](LICENSE)
[![Contributors](https://img.shields.io/github/contributors/CorwinDev/Discord-Bot?style=flat-square&color=16826C)](https://github.com/CorwinDev/Discord-Bot/graphs/contributors)

**[Invite the public bot](https://discord.com/api/oauth2/authorize?client_id=860390761307439114&permissions=8&scope=bot%20applications.commands)** · **[Self-host](#self-host)** · **[Join the support server](https://discord.gg/techpoint-1016942011024158782)**

</div>

> [!NOTE]
> The public invite requests Administrator permission. Review the permissions before adding the bot to your server.

## Features

Type `/help` in Discord to browse commands by category.

| What you want to do | Tools |
| --- | --- |
| Keep conversations on track | Moderation, AutoMod, sticky messages |
| Support members | Tickets, suggestions, announcements |
| Personalize your server | Reaction roles, custom commands, server setup |
| Run community events | Giveaways, games, birthdays |
| Bring people into voice channels | Music, radio, soundboard |
| Track activity | Levels, profiles, invite tracking, server statistics |

<details>
<summary>View the bot in Discord</summary>

![Preview of Discord-Bot commands and responses](https://cdn.discordapp.com/attachments/778665159316209748/1055832339328024666/207117434-d98356b1-bf19-418e-9e12-0ef83e0d9a21.png)

</details>

## Self-host

Use **Node.js 24** to match the [Dockerfile](Dockerfile). You’ll also need Git, npm, a [Discord application](https://discord.com/developers/applications), and a [MongoDB connection string](https://www.mongodb.com/atlas).

### 1. Set up Discord

In the Developer Portal, open your application and copy its **Application ID**. Under **Bot**, get the bot token and enable **Server Members Intent** and **Message Content Intent**. Install the application on your server with the `bot` and `applications.commands` scopes.

### 2. Install the bot

```bash
git clone https://github.com/CorwinDev/Discord-Bot.git
cd Discord-Bot
npm install
```

Copy [`.env.example`](.env.example) to `.env` in the project root. Fill in these values first.

| Variable | Value |
| --- | --- |
| `DISCORD_TOKEN` | Bot token from the **Bot** tab |
| `DISCORD_ID` | Application ID from **General Information** |
| `MONGO_TOKEN` | MongoDB connection string |

Keep `.env` private. Remove tokens and connection strings from logs before sharing them.

<details>
<summary>Configure music, GIFs, webhooks, and other integrations</summary>

| Integration | Environment variables |
| --- | --- |
| Lavalink audio server | `LAVALINK_HOST`, `LAVALINK_PORT`, `LAVALINK_PASSWORD`, `LAVALINK_SECURE` |
| [Spotify](https://developer.spotify.com/dashboard) | `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` |
| [GIPHY](https://developers.giphy.com/) | `GIPHY_TOKEN` |
| AI chatbot | `OPENAI` |
| Discord logging | `WEBHOOK_ID`, `WEBHOOK_TOKEN` |
| Top.gg | `TOPGG_TOKEN` |

For music playback, connect the bot to a running Lavalink server. If you host Lavalink yourself, use the Java version required by your Lavalink release.

</details>

### 3. Start the bot

```bash
npm start
```

When the bot comes online, run `/help` in your server to check that slash commands respond.

<details>
<summary>Owner setup · Developer badge</summary>

With MongoDB configured, replace `YOUR_DISCORD_ID` with your own Discord user ID and run the following command from the project root.

```bash
npm run add-dev -- YOUR_DISCORD_ID
```

Only grant developer access to people you trust. See [the developer script](src/dev.js) for details.

</details>

## Support and contributions

[Ask for help on Discord](https://discord.gg/techpoint-1016942011024158782) · [Report a bug or request a feature](https://github.com/CorwinDev/Discord-Bot/issues) · [Sponsor CorwinDev](https://github.com/sponsors/CorwinDev)

For bug reports, include the command you ran, what you expected, what happened, and any relevant logs with secrets removed.

## Credits and license

[CorwinDev](https://github.com/CorwinDev) maintains this updated version of [Dbot](https://github.com/DotwoodMedia/Dbot), originally created by [Dotwood Media](https://github.com/DotwoodMedia) and [Graphix Development](https://github.com/GraphixDevelopment).

Please credit the original authors and retain the copyright and permission notices in the [MIT license](LICENSE).
