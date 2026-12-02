const env = require('./config/env');

/**
 * Chạy dưới supervisor theo mặc định: nếu tiến trình bot sập (lỗi nghiêm trọng, hết RAM, bị kill...),
 * supervisor tự bật lại và báo lên webhook. Tắt bằng AUTO_SUPERVISE=false (khi đã có Docker restart / PM2).
 * Supervisor sẽ chạy lại chính file này với biến SUPERVISOR_RESTARTS, lúc đó mới vào phần bot thật.
 * Bỏ qua khi dùng `node --watch` (npm run dev) hoặc khi file này được require từ nơi khác.
 */
const supervised = process.env.SUPERVISOR_RESTARTS !== undefined;
const watching = process.execArgv.some((arg) => arg.startsWith('--watch'));

if (require.main === module && env.AUTO_SUPERVISE && !supervised && !watching) {
  require('./supervisor');
} else {
  void main();
}

async function main() {
  const { Client, GatewayIntentBits, Partials, Collection } = require('discord.js');
  const loadCommands = require('./handlers/loadCommands');
  const loadEvents = require('./handlers/loadEvents');

  if (!env.DISCORD_TOKEN) {
    console.error('❌ Thiếu biến môi trường DISCORD_TOKEN. Đặt token trong Secrets/Variables của hosting, Docker hoặc file .env khi chạy local.');
    process.exitCode = 78;
    return;
  }

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMessageReactions,
      GatewayIntentBits.GuildVoiceStates
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.GuildMember]
  });

  client.commands = new Collection();
  client.cooldowns = new Collection();

  loadCommands(client);
  loadEvents(client);

  process.on('unhandledRejection', err => {
    console.error('⚠️  Unhandled promise rejection:', err);
  });

  try {
    await require('./monitor').start(client, env.DISCORD_TOKEN);
  } catch (err) {
    console.error('⚠️ Không bật được phần giám sát, bot tiếp tục ở chế độ thường:', err);
    if (!client.isReady() && !client.ws.shards.size) {
      try {
        await client.login(env.DISCORD_TOKEN);
      } catch (loginError) {
        console.error('❌ Không đăng nhập được Discord:', loginError);
        process.exitCode = 78;
      }
    }
  }
}