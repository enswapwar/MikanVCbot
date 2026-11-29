require("dotenv").config();

console.log("TOKEN:", process.env.DISCORD_TOKEN ? "読み込み成功" : "読み込み失敗");
console.log("CLIENT_ID:", process.env.CLIENT_ID ? "読み込み成功" : "読み込み失敗");

const {
  Client,
  GatewayIntentBits
} = require("discord.js");

const {
  joinVoiceChannel,
  VoiceConnectionStatus,
  entersState
} = require("@discordjs/voice");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates
  ]
});

const connections = new Map();

async function connectVC(interaction) {
  const member = await interaction.guild.members.fetch(
    interaction.user.id
  );

  const channel = member.voice.channel;

  if (!channel) {
    return interaction.reply({
      content: "実行者はVCに入ってください",
      ephemeral: true
    });
  }

  if (!channel.joinable) {
    return interaction.reply({
      content: "oops! このVCに入る権限がないようです！",
      ephemeral: true
    });
  }

  const old = connections.get(interaction.guildId);

  if (old) {
    old.destroy();
    connections.delete(interaction.guildId);
  }

  const connection = joinVoiceChannel({
    channelId: channel.id,
    guildId: interaction.guildId,
    adapterCreator: interaction.guild.voiceAdapterCreator,
    selfDeaf: true,
    selfMute: true
  });

  connections.set(interaction.guildId, connection);

  connection.on("stateChange", async (oldState, newState) => {
    console.log(
      `[${interaction.guild.name}] ${oldState.status} -> ${newState.status}`
    );

    if (newState.status === VoiceConnectionStatus.Disconnected) {
      try {
        await entersState(
          connection,
          VoiceConnectionStatus.Connecting,
          5000
        );
      } catch {
        if (connections.get(interaction.guildId) !== connection) return;

        connection.destroy();
        connections.delete(interaction.guildId);
      }
    }
  });

  connection.on("error", error => {
    console.error("Voice Error:", error);
  });

  try {
    await entersState(
      connection,
      VoiceConnectionStatus.Ready,
      30000
    );

    await interaction.reply({
      content: `**${channel.name}** jointed!`,
      ephemeral: true
    });
  } catch (error) {
    if (connections.get(interaction.guildId) === connection) {
      connection.destroy();
      connections.delete(interaction.guildId);
    }

    await interaction.reply({
      content: "oops! error!",
      ephemeral: true
    }).catch(() => {});

    console.error(error);
  }
}

async function disconnectVC(interaction) {
  const connection = connections.get(interaction.guildId);

  if (!connection) {
    return interaction.reply({
      content: "現在VCに接続していません。",
      ephemeral: true
    });
  }

  connection.destroy();
  connections.delete(interaction.guildId);

  await interaction.reply({
    content: "leave",
    ephemeral: true
  });
}

client.once("ready", () => {
  console.log(`ログイン成功: ${client.user.tag}`);
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;

  try {
    if (interaction.commandName === "join") {
      await connectVC(interaction);
    }

    if (interaction.commandName === "leave") {
      await disconnectVC(interaction);
    }
  } catch (error) {
    console.error(error);

    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: "oooooooops!!!? error...",
        ephemeral: true
      }).catch(() => {});
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
